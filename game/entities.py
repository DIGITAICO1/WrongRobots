import math
import re
import time

from . import config as C

NAME_RE = re.compile(r"[^\w\-. çğıöşüÇĞİÖŞÜ]", re.UNICODE)

# Karakter özelleştirme: istemci renk paletlerini tutar, sunucu sadece indeks aralığını doğrular.
PROFILE_LIMITS = {"suit": 10, "visor": 8, "helmet": 8, "pack": 6, "patch": 8, "skin": 8, "hair": 10, "hcol": 10,
                  "beard": 5, "outfit": 4, "pants": 8, "boots": 5, "gloves": 4, "mask": 4, "glasses": 4, "eyes": 5, "face": 4}

# Eşya kodları (istemciyle paylaşılır)
ICODE = {None: 0, "flashlight": 1, "battery": 2, "medkit": 3, "fuse": 4, "card_a": 5, "card_b": 6,
         "wipekey": 7, "ammo": 8}
ICODE_REV = {v: k for k, v in ICODE.items()}


def num(v, default=0.0, lo=-1e9, hi=1e9):
    """Güvenli sayı dönüşümü (NaN/inf/yanlış tür gelirse varsayılanı döndürür)."""
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return default
    if not math.isfinite(v):
        return default
    return max(lo, min(hi, float(v)))


def clean_name(raw, fallback):
    if not isinstance(raw, str):
        return fallback
    name = NAME_RE.sub("", raw).strip()
    name = re.sub(r"\s+", " ", name)[:14]
    return name or fallback


def clean_profile(raw, old=None):
    base = dict(old) if old else {k: 0 for k in PROFILE_LIMITS}
    if isinstance(raw, dict):
        for k, lim in PROFILE_LIMITS.items():
            v = raw.get(k)
            if isinstance(v, int) and not isinstance(v, bool) and 0 <= v < lim:
                base[k] = v
    return base


class Player:
    def __init__(self, pid, name, profile, client=None):
        self.id = pid
        self.name = name
        self.profile = profile
        self.client = client
        self.ready = False
        self.reset()

    def reset(self):
        self.x = 0.0
        self.z = 0.0
        self.y = 0.0
        self.lv = 0
        self.ry = 0.0
        self.pitch = 0.0
        self.fl = False
        self.sprint = False
        self.moving = False
        self.water = False
        self.hp = C.MAX_HP
        self.state = "alive"      # alive | down | dead
        self.down_t = 0.0
        self.ammo = C.MAG_SIZE
        self.res = C.START_RESERVE
        self.inv = [None] * C.INV_SLOTS
        self.sel = 0
        self.has_light = False
        self.bat = 100.0
        self.trav = 0.0
        self.trav_to = 0
        self.reload_t = 0.0
        self.fire_cd = 0.0
        self.hold = False
        self.revive = 0.0
        self.last_inp = time.monotonic()
        self.fix = False
        self.focus = None
        self.bark_t = 0.0
        self.kills = 0
        self.revives = 0

    def hand_code(self):
        return ICODE.get(self.inv[self.sel], 0)

    def lobby_dict(self):
        return {"id": self.id, "name": self.name, "pf": self.profile, "rd": self.ready}
