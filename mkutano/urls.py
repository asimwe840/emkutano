from django.urls import path
from . import views

urlpatterns = [
    path('', views.ukurasa_mkuu, name='home'),
    path('dashboard/', views.dashibodi, name='dashboard'),
    path('mkutano/', views.orodha_mikutano, name='list_meetings'),
    path('mkutano/create/', views.unda_mkutano, name='create_meeting'),
    path('mkutano/<uuid:meeting_id>/', views.maelezo_mkutano, name='description'),
    path('mkutano/<uuid:meeting_id>/start/', views.anza_mkutano, name='start_meeting'),
    path('mkutano/<uuid:meeting_id>/room/', views.chumba_mkutano, name='room_meeting'),
    path('mkutano/<uuid:meeting_id>/finish/', views.maliza_mkutano, name='maliza_mkutano'),
    path('mkutano/<uuid:meeting_id>/invites/', views.manage_invites, name='manage_invites'),
    path('mkutano/<uuid:meeting_id>/invites/send/', views.send_invite, name='send_invite'),
    path('invite/<int:invite_id>/delete/', views.delete_invite, name='delete_invite'),
    path('join/<uuid:token>/', views.join_via_token, name='join_via_token'),
    path('join/', views.token_join_page, name='token_join_page'),
    path('mkutano/<uuid:meeting_id>/guest/', views.guest_room, name='guest_room'),
]
