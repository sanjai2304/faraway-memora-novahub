from flask import Flask
from flask_sqlalchemy import SQLAlchemy
from flask_jwt_extended import JWTManager
from flask_bcrypt import Bcrypt
from flask_cors import CORS
import os

db = SQLAlchemy()
jwt = JWTManager()
bcrypt = Bcrypt()

def create_app(config_name='default'):
    app = Flask(__name__)
    
    # Load config
    from app.config import config
    app.config.from_object(config[config_name])
    
    # Ensure upload directory exists
    os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
    
    # Initialize extensions
    db.init_app(app)
    jwt.init_app(app)
    bcrypt.init_app(app)
    CORS(app, origins=[app.config['FRONTEND_URL']], supports_credentials=True)
    
    # Register blueprints
    from app.routes.auth import auth_bp
    from app.routes.profiles import profiles_bp
    from app.routes.memories import memories_bp
    from app.routes.agent import agent_bp
    from app.routes.search import search_bp
    from app.routes.family import family_bp
    from app.routes.wisdom import wisdom_bp
    
    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(profiles_bp, url_prefix='/api/profiles')
    app.register_blueprint(memories_bp, url_prefix='/api/memories')
    app.register_blueprint(agent_bp, url_prefix='/api/agent')
    app.register_blueprint(search_bp, url_prefix='/api/search')
    app.register_blueprint(family_bp, url_prefix='/api/family')
    app.register_blueprint(wisdom_bp, url_prefix='/api/wisdom')
    
    # Create tables
    with app.app_context():
        db.create_all()
    
    @app.route('/api/health')
    def health():
        return {'status': 'ok', 'service': 'LegacyMind AI API'}
    
    return app
