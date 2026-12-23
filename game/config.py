"""WrongRobots sunucu ayarları. Çoğu değer ortam değişkeniyle (Render > Environment) değiştirilebilir."""
import os

TICK_HZ = 15                 # sunucu simülasyonu ve anlık görüntü (snapshot) hızı
DT = 1.0 / TICK_HZ

MAX_PLAYERS = 6
# Varsayılan 1: oyun tek başına da bitirilebilir. Zorunlu çok oyunculu istersen MIN_PLAYERS=2 yap.
MIN_PLAYERS = max(1, min(MAX_PLAYERS, int(os.environ.get("MIN_PLAYERS", "1"))))
MAX_ROOMS = int(os.environ.get("MAX_ROOMS", "25"))
MAX_CONNECTIONS = int(os.environ.get("MAX_CONNECTIONS", "150"))

BRIEF_SECONDS = 8.0          # oyun başında hikaye brifingi (robotlar bu sırada hareketsiz)
END_RETURN_SECONDS = 25.0    # oyun bitince lobiye otomatik dönüş

# Oyuncu
PLAYER_R = 0.4
EYE = 1.6
WALK_SPEED = 3.6
SPRINT_SPEED = 6.0
MAX_HP = 100
DOWN_SECONDS = 45.0
REVIVE_SECONDS = 3.0
REVIVE_HP = 40
INV_SLOTS = 3

# Silah (EMP tabancası)
MAG_SIZE = 12
START_RESERVE = 24
MAX_RESERVE = 60
FIRE_COOLDOWN = 0.28
RELOAD_SECONDS = 1.6
SHOT_RANGE = 45.0
AMMO_PICKUP = 12
MED_HEAL = 55

# El feneri
BAT_DRAIN = 100.0 / 420.0    # %/sn (yaklaşık 7 dakika)
BAT_ITEM = 60.0

# Asansör
LIFT_SECONDS = 3.6

# Hedefler
FUSE_COUNT = 3
MAX_ROBOTS_PER_LEVEL = 16
WAVE_INTERVAL = 15.0

# Zorluk: 0 kolay, 1 normal, 2 kabus
DIFF = (
    {"speed": 0.86, "count": 0.72, "dmg": 0.8, "hunt": 175.0, "proto": False},
    {"speed": 0.93, "count": 0.88, "dmg": 0.9, "hunt": 150.0, "proto": True},
    {"speed": 1.15, "count": 1.4, "dmg": 1.3, "hunt": 90.0, "proto": True},
)

# Konuşma (banter) senaryoları: istemci tablolarındaki sayılarla eşleşmeli
NUM_CONV = {"solo": 5, "duo": 8, "trio": 3}
BARK_CATS = ("hurt", "scare", "spotted", "battery", "fuse", "revive", "thanks", "down_mate", "kill",
             "door", "trap", "light", "lift", "heal", "key")
LANGS = ("en", "tr")
