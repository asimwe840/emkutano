import json
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async


class MkutanoConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.room_id = self.scope['url_route']['kwargs']['chumba_id']
        self.group_name = f'mkutano_{self.room_id}'
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

        user = self.scope['user']
        if user.is_authenticated:
            await self.channel_layer.group_send(self.group_name, {
                'type': 'user_joined',
                'user_id': user.id,
                'user_name': user.get_full_name() or user.username,
            })

    async def disconnect(self, close_code):
        user = self.scope['user']
        if user.is_authenticated:
            await self.channel_layer.group_send(self.group_name, {
                'type': 'user_left',
                'user_id': user.id,
                'user_name': user.get_full_name() or user.username,
            })
        await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive(self, text_data):
        data = json.loads(text_data)
        msg_type = data.get('type')
        user = self.scope['user']

        if msg_type == 'chat_message':
            await self.save_message(user, data['message'])
            await self.channel_layer.group_send(self.group_name, {
                'type': 'chat_message',
                'message': data['message'],
                'user_id': user.id if user.is_authenticated else data.get('guest_id', 'guest'),
                'user_name': user.get_full_name() or user.username if user.is_authenticated else data.get('guest_name', 'Guest'),
                'timestamp': data.get('timestamp', ''),
            })

        elif msg_type == 'webrtc_signal':
            await self.channel_layer.group_send(self.group_name, {
                'type': 'webrtc_signal',
                'signal': data['signal'],
                'from_user_id': user.id if user.is_authenticated else data.get('guest_id'),
                'from_user_name': user.get_full_name() or user.username if user.is_authenticated else data.get('guest_name', 'Guest'),
                'target_user_id': data.get('target_user_id'),
            })

        elif msg_type == 'media_state':
            await self.channel_layer.group_send(self.group_name, {
                'type': 'media_state',
                'user_id': user.id if user.is_authenticated else data.get('guest_id'),
                'user_name': user.get_full_name() or user.username if user.is_authenticated else data.get('guest_name', 'Guest'),
                'mic_on': data.get('mic_on', True),
                'cam_on': data.get('cam_on', True),
            })

        elif msg_type == 'raise_hand':
            await self.channel_layer.group_send(self.group_name, {
                'type': 'raise_hand',
                'user_id': user.id if user.is_authenticated else data.get('guest_id'),
                'user_name': user.get_full_name() or user.username if user.is_authenticated else data.get('guest_name', 'Guest'),
                'raised': data.get('raised', True),
            })

    async def user_joined(self, event):
        await self.send(text_data=json.dumps({
            'type': 'user_joined',
            'user_id': event['user_id'],
            'user_name': event['user_name'],
        }))

    async def user_left(self, event):
        await self.send(text_data=json.dumps({
            'type': 'user_left',
            'user_id': event['user_id'],
            'user_name': event['user_name'],
        }))

    async def chat_message(self, event):
        await self.send(text_data=json.dumps({
            'type': 'chat_message',
            'message': event['message'],
            'user_id': event['user_id'],
            'user_name': event['user_name'],
            'timestamp': event.get('timestamp', ''),
        }))

    async def webrtc_signal(self, event):
        user = self.scope['user']
        target = event.get('target_user_id')
        my_id = user.id if user.is_authenticated else None
        if target is None or str(target) == str(my_id):
            await self.send(text_data=json.dumps({
                'type': 'webrtc_signal',
                'signal': event['signal'],
                'from_user_id': event['from_user_id'],
                'from_user_name': event['from_user_name'],
            }))

    async def media_state(self, event):
        await self.send(text_data=json.dumps({
            'type': 'media_state',
            'user_id': event['user_id'],
            'user_name': event['user_name'],
            'mic_on': event['mic_on'],
            'cam_on': event['cam_on'],
        }))

    async def raise_hand(self, event):
        await self.send(text_data=json.dumps({
            'type': 'raise_hand',
            'user_id': event['user_id'],
            'user_name': event['user_name'],
            'raised': event['raised'],
        }))

    @database_sync_to_async
    def save_message(self, user, text):
        from .models import Meeting, Message
        if not user.is_authenticated:
            return
        try:
            meeting = Meeting.objects.get(room_id=self.room_id)
            Message.objects.create(meeting=meeting, user=user, message=text)
        except Meeting.DoesNotExist:
            pass
