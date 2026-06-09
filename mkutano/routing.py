from django.urls import re_path
from . import consumers

websocket_urlpatterns = [
    re_path(r'ws/mkutano/(?P<chumba_id>[^/]+)/$', consumers.MkutanoConsumer.as_asgi()),
]
