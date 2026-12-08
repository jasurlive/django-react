#!/usr/bin/env python3
"""Django's command-line utility for administrative tasks."""
import os
import sys
from pathlib import Path

from dotenv import load_dotenv


def main():
    """Run administrative tasks."""
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
    load_dotenv(Path(__file__).resolve().parent / '.env')
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Couldn't import Django. Are you sure it's installed and "
            "available on your PYTHONPATH environment variable? Did you "
            "forget to activate a virtual environment?"
        ) from exc
    # runserver without a port uses BACKEND_PORT from .env
    if os.getenv('BACKEND_PORT'):
        from django.core.management.commands import runserver
        runserver.Command.default_port = os.environ['BACKEND_PORT']
    execute_from_command_line(sys.argv)


if __name__ == '__main__':
    main()
