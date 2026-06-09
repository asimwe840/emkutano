# 🦅 e-Mkutano — Mfumo wa Mikutano ya Video
## Serikali ya Jamhuri ya Muungano wa Tanzania

Mfumo wa kisasa wa video conference ulioundwa kwa ajili ya Serikali ya Tanzania,
ukitumia Django, Django Channels (WebSocket), na WebRTC kwa video ya moja kwa moja.

---

## 🚀 Jinsi ya Kuendesha

### 1. Sakinisha mahitaji
```bash
pip install -r requirements.txt
```

### 2. Endesha migrations
```bash
python manage.py migrate
```

### 3. Unda superuser (kama bado hujaunda)
```bash
python manage.py createsuperuser
```

### 4. Endesha server
```bash
daphne emkutano_project.asgi:application
```
Kisha fungua: **http://localhost:8000**

---

## 👤 Watumiaji wa Demo (tayari wako)

| Jina la Mtumiaji | Nenosiri   | Jukumu     |
|------------------|------------|------------|
| admin            | admin123   | Msimamizi  |
| juma             | demo123    | Mtumiaji   |
| fatma            | demo123    | Mtumiaji   |
| peter            | demo123    | Mtumiaji   |

---

## ✨ Vipengele

- 📹 **Video Conference** — WebRTC peer-to-peer, video na sauti
- 🔇 **Kudhibiti Media** — Zima/washa kamera na maikrofoni
- 🖥️ **Kushiriki Skrini** — Shiriki skrini yako na washiriki wote
- 💬 **Gumzo la Mkutano** — Chat wakati wa mkutano
- 👥 **Orodha ya Washiriki** — Ona nani yuko kwenye mkutano
- 📝 **Kumbukumbu** — Hifadhi yaliyojadiliwa na maamuzi
- 🔒 **Usalama** — Login inahitajika, ruhusa zinadhibitiwa
- ⏱️ **Timer** — Muda wa mkutano unaonyeshwa

## 🏗️ Muundo wa Mradi

```
emkutano/
├── emkutano_project/
│   ├── settings.py      # Mipangilio ya Django
│   ├── urls.py          # URL za msingi
│   ├── asgi.py          # WebSocket config
│   └── wsgi.py
├── mkutano/
│   ├── models.py        # Mkutano, Ujumbe, Kumbukumbu
│   ├── views.py         # Mantiki ya kurasa
│   ├── consumers.py     # WebSocket consumers
│   ├── routing.py       # WebSocket routes
│   ├── urls.py          # URL za app
│   └── admin.py
├── templates/mkutano/   # HTML templates
├── static/
│   ├── css/msingi.css   # Muundo wa jumla
│   ├── css/chumba.css   # Muundo wa chumba cha video
│   └── js/chumba.js     # WebRTC + WebSocket logic
├── requirements.txt
└── manage.py
```

## 📡 Teknolojia

- **Backend**: Django 4.2, Django Channels 4.0
- **WebSocket**: Daphne ASGI server
- **Video**: WebRTC (peer-to-peer, bila server ya kati)
- **Signaling**: Django Channels (InMemoryChannelLayer)
- **STUN**: Google public STUN servers
- **Database**: SQLite (badilisha PostgreSQL kwa production)
- **Frontend**: HTML5, CSS3, Vanilla JavaScript

## 🔧 Kwa Production

1. Badilisha `SECRET_KEY` na kuifanya salama
2. Weka `DEBUG = False`
3. Tumia PostgreSQL badala ya SQLite
4. Tumia Redis kwa Channel Layers: `channels_redis`
5. Weka TURN server kwa WebRTC (coturn)
6. Sanidi HTTPS/SSL

