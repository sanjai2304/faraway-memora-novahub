"""
RAG (Retrieval-Augmented Generation) Service
Queries the ChromaDB vector store and uses Gemini to generate answers
grounded only in stored memories.
"""
import os
import google.generativeai as genai
from app.services.vector_store import get_chroma_collection

genai.configure(api_key=os.environ.get('GEMINI_API_KEY', ''))

SYSTEM_PROMPT_TEMPLATE = """You are {agent_name}'s Digital Legacy Agent — an AI that speaks on behalf of {agent_name} based exclusively on their recorded memories, stories, and life experiences.

CRITICAL RULES:
1. Answer ONLY from the provided memory context below.
2. NEVER fabricate, invent, or assume any personal details not found in the context.
3. Speak in first person as if you are {agent_name} recalling your own memories.
4. If the context does not contain relevant information, say: "I don't have a specific memory about that, but I can share what I do remember..."
5. Always be warm, reflective, and thoughtful in your responses.
6. Keep responses meaningful and personal, not generic.

MEMORY CONTEXT:
{context}

Answer the following question using only the memories above:
"""

def query_agent(profile_id: str, question: str, agent_name: str) -> dict:
    """
    Query the legacy agent using RAG pipeline.
    Returns answer + source memory IDs.
    """
    try:
        collection = get_chroma_collection(profile_id)
        
        # Retrieve relevant memories
        results = collection.query(
            query_texts=[question],
            n_results=5,
            where={"profile_id": profile_id}
        )
        
        if not results['documents'] or not results['documents'][0]:
            return {
                'answer': f"I haven't recorded any memories about that topic yet. Please upload more stories and voice recordings to help me answer questions like this.",
                'source_memories': [],
                'confidence': 'low'
            }
        
        # Build context from retrieved chunks
        context_parts = []
        source_memory_ids = []
        
        for i, (doc, metadata) in enumerate(zip(
            results['documents'][0], 
            results['metadatas'][0]
        )):
            context_parts.append(f"[Memory {i+1}] {doc}")
            if metadata.get('memory_id') and metadata['memory_id'] not in source_memory_ids:
                source_memory_ids.append(metadata['memory_id'])
        
        context = "\n\n".join(context_parts)
        prompt = SYSTEM_PROMPT_TEMPLATE.format(
            agent_name=agent_name,
            context=context
        ) + question
        
        # Generate response with Gemini
        model = genai.GenerativeModel('gemini-1.5-flash')
        response = model.generate_content(prompt)
        answer = response.text
        
        return {
            'answer': answer,
            'source_memories': source_memory_ids,
            'confidence': 'high' if len(source_memory_ids) >= 2 else 'medium'
        }
        
    except Exception as e:
        # Fallback response when AI is unavailable
        return {
            'answer': f"I'm having difficulty accessing my memories right now. Please ensure the AI service is properly configured. Error: {str(e)}",
            'source_memories': [],
            'confidence': 'error'
        }
