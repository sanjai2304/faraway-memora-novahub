"""
AI Processing Engine
Orchestrates memory ingestion: transcription → chunking → vectorization → wisdom extraction
"""
import os
import re
from typing import List
import google.generativeai as genai
from app.services.vector_store import add_memory_to_vector_store

genai.configure(api_key=os.environ.get('GEMINI_API_KEY', ''))

def chunk_text(text: str, chunk_size: int = 500, overlap: int = 50) -> List[str]:
    """Split text into overlapping chunks for vectorization."""
    if not text or len(text) < chunk_size:
        return [text] if text else []
    
    words = text.split()
    chunks = []
    start = 0
    
    while start < len(words):
        end = min(start + chunk_size, len(words))
        chunk = ' '.join(words[start:end])
        chunks.append(chunk)
        start += chunk_size - overlap
    
    return chunks

def transcribe_audio(file_path: str) -> str:
    """
    Transcribe audio file to text.
    Uses OpenAI Whisper if available, otherwise returns placeholder.
    """
    try:
        import whisper
        model = whisper.load_model("base")
        result = model.transcribe(file_path)
        return result.get('text', '')
    except ImportError:
        return f"[Audio transcription requires Whisper. Install with: pip install openai-whisper]"
    except Exception as e:
        return f"[Transcription failed: {str(e)}]"

def extract_text_from_pdf(file_path: str) -> str:
    """Extract text from PDF document."""
    try:
        import PyPDF2
        with open(file_path, 'rb') as f:
            reader = PyPDF2.PdfReader(f)
            text = ' '.join([page.extract_text() or '' for page in reader.pages])
        return text.strip()
    except Exception as e:
        return f"[PDF extraction failed: {str(e)}]"

def extract_wisdom_with_ai(text: str, category: str = '') -> List[dict]:
    """Use Gemini to extract life lessons, quotes, and advice from memory text."""
    if not text or len(text) < 50:
        return []
    
    try:
        model = genai.GenerativeModel('gemini-1.5-flash')
        prompt = f"""Analyze this personal memory/story and extract valuable wisdom.

Memory text:
"{text[:3000]}"

Extract up to 3 items from this list (only what's clearly present):
- Life lessons learned
- Personal advice or guidance  
- Meaningful quotes or sayings
- Core values demonstrated

Return JSON array format:
[
  {{"type": "lesson|advice|quote|value", "content": "...", "category": "Family|Career|Faith|Life"}}
]

Return only the JSON array, nothing else. If no clear wisdom, return [].
"""
        response = model.generate_content(prompt)
        text_response = response.text.strip()
        
        # Extract JSON from response
        json_match = re.search(r'\[.*?\]', text_response, re.DOTALL)
        if json_match:
            import json
            return json.loads(json_match.group())
        return []
    except Exception:
        return []

def process_memory_async(memory_id: str):
    """
    Process a memory: extract text, chunk, vectorize, extract wisdom.
    In production this would run as a Celery task.
    For demo: runs synchronously in a background thread.
    """
    import threading
    thread = threading.Thread(target=_process_memory, args=(memory_id,), daemon=True)
    thread.start()

def _process_memory(memory_id: str):
    """Core memory processing logic."""
    from app import create_app, db
    from app.models.memory import Memory, WisdomEntry
    
    app = create_app()
    with app.app_context():
        memory = Memory.query.get(memory_id)
        if not memory:
            return
        
        full_text = memory.content or ''
        
        # Extract text based on file type
        if memory.file_url and memory.file_type in ['audio', 'video']:
            upload_dir = app.config.get('UPLOAD_FOLDER', './uploads')
            # Construct file path from URL
            parts = memory.file_url.split('/')
            if len(parts) >= 4:
                file_path = os.path.join(upload_dir, parts[-2], parts[-1])
                if os.path.exists(file_path):
                    transcript = transcribe_audio(file_path)
                    memory.transcript = transcript
                    full_text = transcript + ' ' + full_text
        
        elif memory.file_url and memory.file_type == 'document':
            upload_dir = app.config.get('UPLOAD_FOLDER', './uploads')
            parts = memory.file_url.split('/')
            if len(parts) >= 4:
                file_path = os.path.join(upload_dir, parts[-2], parts[-1])
                if os.path.exists(file_path) and file_path.endswith('.pdf'):
                    pdf_text = extract_text_from_pdf(file_path)
                    full_text = full_text + ' ' + pdf_text
        
        if not full_text.strip():
            memory.is_processed = True
            db.session.commit()
            return
        
        # Chunk and vectorize
        chunks = chunk_text(full_text)
        if chunks:
            metadata = {
                'title': memory.title,
                'category': memory.category or '',
                'life_period': memory.life_period or '',
                'file_type': memory.file_type or '',
                'year': str(memory.year) if memory.year else ''
            }
            ids = add_memory_to_vector_store(memory.profile_id, memory_id, chunks, metadata)
            memory.vector_id = ids[0] if ids else None
        
        # Extract wisdom
        wisdom_items = extract_wisdom_with_ai(full_text, memory.category or '')
        for item in wisdom_items:
            wisdom = WisdomEntry(
                profile_id=memory.profile_id,
                memory_id=memory_id,
                wisdom_type=item.get('type', 'lesson'),
                content=item.get('content', ''),
                category=item.get('category', memory.category)
            )
            db.session.add(wisdom)
        
        memory.is_processed = True
        db.session.commit()
