from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from app import db
from app.models.memory import FamilyMember

family_bp = Blueprint('family', __name__)

@family_bp.route('', methods=['GET'])
@jwt_required()
def list_family():
    profile_id = request.args.get('profile_id')
    members = FamilyMember.query.filter_by(profile_id=profile_id).all()
    return jsonify({'members': [m.to_dict() for m in members]}), 200

@family_bp.route('/invite', methods=['POST'])
@jwt_required()
def invite_member():
    user_id = get_jwt_identity()
    data = request.get_json()
    
    member = FamilyMember(
        profile_id=data.get('profile_id'),
        invited_by=user_id,
        email=data.get('email'),
        name=data.get('name'),
        relationship=data.get('relationship'),
        access_level=data.get('access_level', 'view'),
    )
    db.session.add(member)
    db.session.commit()
    return jsonify({'member': member.to_dict()}), 201

@family_bp.route('/<member_id>', methods=['DELETE'])
@jwt_required()
def remove_member(member_id):
    member = FamilyMember.query.get_or_404(member_id)
    db.session.delete(member)
    db.session.commit()
    return jsonify({'message': 'Member removed'}), 200
