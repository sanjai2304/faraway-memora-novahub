"""
Vector Store Service using ChromaDB
Manages memory embeddings for semantic search and RAG retrieval.
"""
import os
import chromadb
from chromadb.utils import embedding_functions
from typing import List, Dict

CHROMA_PERSIST_DIR = os.environ.get('CHROMA_PERSIST_DIR', './chroma_db')

# Use Gemini embeddings or fall back to sentence-transformers
def get_embedding_function():
    api_key = os.environ.get('GEMINI_API_KEY', '')
    if api_key:
        return embedding_functions.GoogleGenerativeAiEmbeddingFunction(
            api_key=api_key,
            model_name="models/embedding-001"
        )
    return embedding_functions.DefaultEmbeddingFunction()

_client = None
def get_client():
    global _client
    if _client is None:
        _client = chromadb.PersistentClient(path=CHROMA_PERSIST_DIR)
    return _client

def get_chroma_collection(profile_id: str):
    """Get or create a ChromaDB collection for a profile."""
    client = get_client()
    collection_name = f"profile_{profile_id.replace('-', '_')}"
    try:
        return client.get_or_create_collection(
            name=collection_name,
            embedding_function=get_embedding_function(),
            metadata={"hnsw:space": "cosine"}
        )
    except Exception:
        return client.get_or_create_collection(name=collection_name)

def add_memory_to_vector_store(profile_id: str, memory_id: str, chunks: List[str], 
                                metadata: Dict) -> List[str]:
    """Add memory text chunks to ChromaDB."""
    collection = get_chroma_collection(profile_id)
    ids = [f"{memory_id}_chunk_{i}" for i in range(len(chunks))]
    
    metadatas = [{**metadata, 'memory_id': memory_id, 'profile_id': profile_id, 'chunk_index': i}
                 for i in range(len(chunks))]
    
    collection.add(
        documents=chunks,
        metadatas=metadatas,
        ids=ids
    )
    return ids

def search_memories(profile_id: str, query: str, limit: int = 10) -> List[Dict]:
    """Semantic search over stored memories."""
    try:
        collection = get_chroma_collection(profile_id)
        results = collection.query(
            query_texts=[query],
            n_results=min(limit, 10),
            where={"profile_id": profile_id}
        )
        
        output = []
        if results['documents'] and results['documents'][0]:
            for doc, metadata, distance in zip(
                results['documents'][0],
                results['metadatas'][0],
                results['distances'][0]
            ):
                output.append({
                    'memory_id': metadata.get('memory_id'),
                    'snippet': doc[:300],
                    'category': metadata.get('category', ''),
                    'relevance': round(1 - distance, 3),
                    'title': metadata.get('title', '')
                })
        return output
    except Exception as e:
        return []

def delete_memory_vectors(profile_id: str, memory_id: str):
    """Remove all vector chunks for a memory."""
    try:
        collection = get_chroma_collection(profile_id)
        # Get all IDs with this memory_id prefix
        existing = collection.get(where={"memory_id": memory_id})
        if existing['ids']:
            collection.delete(ids=existing['ids'])
    except Exception:
        pass
