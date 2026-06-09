# asgi.py
#before was before the other import and after import django

#os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'emkutano_project.settings')
#django.setup()  

import os
import django
from django.core.asgi import get_asgi_application
from channels.routing import ProtocolTypeRouter, URLRouter
from channels.auth import AuthMiddlewareStack
import mkutano.routing

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'emkutano_project.settings')

application = ProtocolTypeRouter({
    "http": get_asgi_application(),
    "websocket": AuthMiddlewareStack(
        URLRouter(mkutano.routing.websocket_urlpatterns)
    ),
})