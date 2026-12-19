"""WrongRobots sunucu ayarları. Çoğu değer ortam değişkeniyle (Render > Environment) değiştirilebilir."""
import os

TICK_HZ = 15                 # sunucu simülasyonu ve anlık görüntü (snapshot) hızı
DT = 1.0 / TICK_HZ

MAX_PLAYERS = 6
# Oyun "sadece multiplayer" olduğu için varsayılan en az 2 oyuncu. Tek başına denemek için
# Render'da MIN_PLAYERS=1 ortam değişkeni ekleyebilirsin.
MIN_PLAYERS = max(1, min(MAX_PLAYERS, int(os.environ.get("MIN_PLAYERS", "2"))))
MAX_ROOMS = int(os.environ.get("MAX_ROOMS", "25"))
MAX_CONNECTIONS = int(os.environ.get("MAX_CONNECTIONS", "150"))

BRIEF_SECONDS = 7.0          # oyun başında hikaye brifingi (robotlar bu sırada hareketsiz)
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

# Silah (EMP tabancası)
MAG_SIZE = 12
START_RESERVE = 24
MAX_RESERVE = 60
FIRE_COOLDOWN = 0.28
RELOAD_SECONDS = 1.6
SHOT_RANGE = 45.0
AMMO_PICKUP = 12
MED_PICKUP = 40

# Hedef
FUSE_COUNT = 3
TERMINAL_SECONDS = 30.0      # tek oyuncuyla terminali ele geçirme süresi
WAVE_INTERVAL = 14.0
MAX_ROBOTS = 24
