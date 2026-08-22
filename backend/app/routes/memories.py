import os
import uuid
from flask import Blueprint, request, jsonify, current_app, send_from_directory
from flask_jwt_extended import jwt_required, get_jwt_identity
from werkzeug.utils import secure_filename
from app import db
from app.models.memory import Memory
from app.services.ai_engine import process_memory_async

memories_bp = Blueprint('memories', __name__)

ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'mp3', 'wav', 'ogg', 'm4a',
                      'mp4', 'webm', 'mov', 'pdf', 'txt', 'doc', 'docx'}

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def get_file_type(filename):
    ext = filename.rsplit('.', 1)[1].lower() if '.' in filename else ''
    if ext in {'mp3', 'wav', 'ogg', 'm4a'}:
        return 'audio'
    elif ext in {'mp4', 'webm', 'mov'}:
        return 'video'
    elif ext in {'png', 'jpg', 'jpeg', 'gif'}:
        return 'photo'
    elif ext in {'pdf', 'doc', 'docx'}:
        return 'document'
    else:
        return 'text'

@memories_bp.route('', methods=['POST'])
@jwt_required()
def upload_memory():
    profile_id = request.form.get('profile_id')
    title = request.form.get('title', 'Untitled Memory')
    content = request.form.get('content', '')
    category = request.form.get('category', 'General')
    life_period = request.form.get('life_period', '')
    year = request.form.get('year')
    
    file_url = None
    file_type = 'text'
    
    if 'file' in request.files:
        file = request.files['file']
        if file and allowed_file(file.filename):
            ext = file.filename.rsplit('.', 1)[1].lower()
            filename = f"{uuid.uuid4()}.{ext}"
            upload_path = os.path.join(current_app.config['UPLOAD_FOLDER'], profile_id)
            os.makedirs(upload_path, exist_ok=True)
            file.save(os.path.join(upload_path, filename))
            file_url = f"/api/files/{profile_id}/{filename}"
            file_type = get_file_type(filename)
    
    memory = Memory(
        profile_id=profile_id,
        title=title,
        content=content,
        file_url=file_url,
        file_type=file_type,
        category=category,
        life_period=life_period,
        year=int(year) if year else None,
    )
    db.session.add(memory)
    db.session.commit()
    
    # Trigger async AI processing
    process_memory_async(memory.id)
    
    return jsonify({'memory': memory.to_dict()}), 201

@memories_bp.route('', methods=['GET'])
@jwt_required()
def list_memories():
    profile_id = request.args.get('profile_id')
    category = request.args.get('category')
    file_type = request.args.get('file_type')
    
    query = Memory.query.filter_by(profile_id=profile_id)
    if category:
        query = query.filter_by(category=category)
    if file_type:
        query = query.filter_by(file_type=file_type)
    
    memories = query.order_by(Memory.created_at.desc()).all()
    return jsonify({'memories': [m.to_dict() for m in memories]}), 200

@memories_bp.route('/<memory_id>', methods=['GET'])
@jwt_required()
def get_memory(memory_id):
    memory = Memory.query.get_or_404(memory_id)
    return jsonify({'memory': memory.to_dict()}), 200

@memories_bp.route('/<memory_id>', methods=['DELETE'])
@jwt_required()
def delete_memory(memory_id):
    memory = Memory.query.get_or_404(memory_id)
    db.session.delete(memory)
    db.session.commit()
    return jsonify({'message': 'Memory deleted'}), 200

@memories_bp.route('/files/<profile_id>/<filename>', methods=['GET'])
def serve_file(profile_id, filename):
    upload_path = os.path.join(current_app.config['UPLOAD_FOLDER'], profile_id)
    return send_from_directory(upload_path, filename)
