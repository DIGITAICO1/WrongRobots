"""Fabrikanın 5 katı (ızgara tabanlı). Sunucu ve istemci aynı veriyi kullanır.

Kat 0: Bodrum  (soyunma odası, pompa, motor odası + jeneratör, kazan, depo, bakım)
Kat 1: Üretim  (montaj salonu, kafeterya, şarj istasyonu, güvenlik ofisi, lavabo, dinlenme)
Kat 2: Kontrol (yönetim holü, arşiv, sunucu odası, kontrol odası, toplantı odası + indirme rafı)
Kat 3: Prototip laboratuvarı (montaj laboratuvarı, beşikler, temiz oda + röle, prototip yuvası, arındırma, ofis)
Kat 4: Çekirdek (reaktör salonu, kasa, terminal odası + silme terminali, soğutma, mahzen)

Hücre karakterleri:  # duvar  . zemin  x kasa  M makine  r raf/rack  p kolon  c dolap/sandık  S güvenlik masası
                     T görev istasyonu  d kapı  k kartlı kapı  g elektrik kapısı  L asansör
"""
import random

W, H = 40, 28
CS = 4.0
WALL_H = 3.6
LIFT = (16, 2)

STATIC_SOLID = set("#xMrpTS")   # dolap/sandık hücreleri katı değil: yalnızca küçük bir kutu çarpar (cont_box)
DOOR_CHARS = set("dkg")

# eşya türleri
SLOT_ITEMS = ("battery", "medkit", "fuse", "card_a", "card_b", "wipekey")
ALL_ITEMS = ("flashlight",) + SLOT_ITEMS + ("ammo",)


def _lv0():
    return {
        "rooms": {
            "locker": (1, 19, 8, 26), "pump": (13, 17, 22, 26), "motor": (11, 5, 26, 13),
            "boiler": (27, 17, 37, 26), "storage": (28, 5, 37, 13), "maint": (1, 5, 6, 13),
            "lobby": (14, 1, 18, 3), "cam": (20, 1, 26, 3),
        },
        "corridors": [(19, 2, 19, 2), (9, 22, 12, 22), (17, 14, 17, 16), (23, 22, 26, 22), (32, 14, 32, 16),
                      (27, 9, 27, 9), (7, 9, 10, 9), (4, 14, 4, 18), (16, 4, 16, 4)],
        "doors": [(19, 2, "d", None), (9, 22, "d", None), (17, 15, "d", None), (23, 22, "d", None), (32, 15, "d", None),
                  (27, 9, "d", None), (7, 9, "d", None), (4, 16, "d", None), (16, 4, "g", None)],
        "props": (
            [("x", c) for c in [(6, 24), (7, 24), (7, 25), (6, 25), (22, 12), (15, 6), (36, 22), (37, 24)]]
            + [("r", c) for c in [(3, 21), (5, 21), (2, 10), (3, 10), (30, 6), (30, 7), (33, 6), (33, 7), (33, 8),
                                  (30, 11), (30, 12), (33, 11), (33, 12)]]
            + [("p", c) for c in [(19, 19), (15, 24), (19, 24), (21, 21), (15, 8), (21, 8), (15, 10), (21, 10), (33, 24)]]
            + [("M", c) for c in [(14, 19), (14, 20), (21, 24), (21, 25), (20, 25),
                                  (12, 6), (13, 6), (12, 7), (13, 7), (24, 6), (25, 6), (24, 7), (25, 7),
                                  (12, 11), (13, 11), (12, 12), (13, 12), (24, 11), (25, 11), (24, 12), (25, 12),
                                  (29, 19), (30, 19), (29, 20), (30, 20), (34, 19), (35, 19), (34, 20), (35, 20),
                                  (2, 12), (3, 12)]]
        ),
        "conts": (
            [(x, 19, "locker", "flashlight") for x in (2, 3, 5, 6, 7, 8)]
            + [(1, 21, "locker", "battery"), (1, 22, "locker", "medkit"), (1, 23, "locker", "battery"),
               (1, 6, "locker", "fuse"), (1, 7, "locker", "battery"),
               (22, 18, "chest", "medkit"), (13, 25, "locker", "battery"),
               (36, 6, "chest", "fuse"), (28, 12, "locker", "ROBOT"), (37, 12, "chest", "ammo"),
               (37, 18, "chest", "battery"), (26, 6, "locker", "ammo"), (26, 2, "locker", "battery")]
        ),
        "items": [("fuse", (35, 24))],
        "cams": [(23, 1), (24, 1)],
        "tasks": [{"pos": (18, 9), "type": "insert", "key": "generator", "need": "fuse", "n": 3, "secs": 0}],
        "bodies": [(22, 3, 1), (2, 9, 0), (20, 24, 1), (14, 10, 2), (35, 24, 3), (30, 10, 0), (8, 24, 2)],
        "notes": [(5, 25, 0), (21, 20, 1), (28, 25, 2)],
        "vents": [(20, 10), (14, 25), (31, 10), (30, 23), (4, 7), (16, 6), (24, 10)],
        "spawns": [(2, 24), (3, 24), (4, 24), (2, 25), (3, 25), (4, 25)],
        "puddles": [("pump", 0.45), ("boiler", 0.12), ("locker", 0.05), ("storage", 0.05), ("motor", 0.1)],
        "scares": [((13, 21, 14, 23), "lights"), ((17, 12, 19, 13), "bang")],
        "dormant": [(36, 24)],
        "zones": ["pump", "motor", "storage", "boiler", "maint"],
        "base": 3,
    }


def _lv1():
    return {
        "rooms": {
            "lobby": (14, 1, 18, 3), "cam": (20, 1, 26, 3), "hall": (8, 5, 30, 13), "cafe": (1, 5, 6, 13), "bay": (12, 17, 28, 26),
            "sec": (32, 5, 37, 13), "wash": (1, 17, 10, 26), "brk": (31, 17, 37, 26),
        },
        "corridors": [(19, 2, 19, 2), (16, 4, 16, 4), (7, 9, 7, 9), (19, 14, 19, 16), (31, 9, 31, 9), (11, 22, 11, 22), (29, 22, 30, 22)],
        "doors": [(19, 2, "d", None), (16, 4, "d", None), (7, 9, "d", None), (19, 15, "d", None), (31, 9, "k", "card_a"),
                  (11, 22, "d", None), (30, 22, "d", None)],
        "props": (
            [("M", (x, z)) for z in (7, 11) for x in list(range(10, 17)) + list(range(22, 29))]
            + [("M", c) for c in [(13, 19), (15, 19), (25, 19), (27, 19), (13, 25), (15, 25), (25, 25), (27, 25)]]
            + [("p", c) for c in [(13, 9), (25, 9)]]
            + [("x", c) for c in [(9, 6), (29, 12), (9, 12), (3, 7), (4, 7), (3, 9), (4, 9), (3, 11), (4, 11),
                                  (20, 23), (21, 23), (33, 19), (34, 19), (33, 21), (34, 21)]]
            + [("r", c) for c in [(3, 18), (5, 18), (7, 18), (37, 20), (37, 21), (34, 8), (35, 8), (34, 10), (35, 10)]]
        ),
        "conts": [(1, 5, "chest", "card_a"), (6, 12, "locker", "battery"), (9, 5, "locker", "ROBOT"),
                  (30, 5, "chest", "ammo"), (37, 12, "chest", "card_b"), (32, 12, "locker", "medkit"),
                  (1, 24, "locker", "battery"), (1, 25, "locker", "medkit"), (10, 25, "locker", "ROBOT"),
                  (37, 18, "chest", "ammo"), (37, 24, "locker", "battery"), (31, 25, "locker", "ROBOT"),
                  (28, 18, "chest", "battery"), (12, 26, "locker", "medkit"), (26, 2, "locker", "medkit")],
        "items": [],
        "cams": [(23, 1), (24, 1)],
        "tasks": [{"pos": (36, 6), "type": "hold", "key": "console", "need": None, "n": 0, "secs": 14}],
        "bodies": [(21, 2, 2), (12, 9, 1), (24, 9, 2), (29, 6, 0), (2, 10, 3), (17, 20, 1), (21, 24, 2), (34, 24, 0),
                   (4, 22, 3), (33, 11, 2)],
        "notes": [(9, 10, 3), (36, 11, 4), (2, 25, 5)],
        "vents": [(20, 9), (10, 13), (28, 12), (20, 22), (14, 22), (34, 22), (33, 9), (4, 12), (5, 22)],
        "spawns": [],
        "puddles": [("wash", 0.6), ("bay", 0.15), ("cafe", 0.1), ("brk", 0.05)],
        "scares": [((18, 8, 20, 10), "lights"), ((18, 17, 20, 18), "ambush"), ((5, 19, 6, 20), "bang")],
        "dormant": [(14, 19), (26, 19), (14, 25), (26, 25)],
        "zones": ["hall", "cafe", "bay", "wash", "brk"],
        "base": 6,
    }


def _lv2():
    return {
        "rooms": {
            "lobby": (14, 1, 18, 3), "cam": (20, 1, 26, 3), "hall": (10, 5, 28, 12), "arch": (1, 5, 8, 13), "srv": (30, 5, 38, 13),
            "ctrl": (12, 16, 28, 24), "board": (30, 17, 38, 24),
        },
        "corridors": [(19, 2, 19, 2), (16, 4, 16, 4), (9, 9, 9, 9), (29, 9, 29, 9), (19, 13, 19, 15), (29, 20, 29, 20)],
        "doors": [(19, 2, "d", None), (16, 4, "d", None), (9, 9, "d", None), (29, 9, "k", "card_b"), (19, 14, "d", None),
                  (29, 20, "d", None)],
        "props": (
            [("p", c) for c in [(13, 7), (25, 7), (13, 10), (25, 10), (17, 20), (23, 20)]]
            + [("x", c) for c in [(11, 6), (27, 11), (14, 19), (15, 19), (24, 19), (25, 19), (14, 22), (15, 22),
                                  (24, 22), (25, 22)] + [(x, z) for z in (20, 21) for x in (33, 34, 35, 36)]]
            + [("r", c) for c in [(3, z) for z in (6, 7, 8, 10, 11, 12)] + [(6, z) for z in (6, 7, 8, 10, 11, 12)]
               + [(32, z) for z in (6, 7, 8, 10, 11, 12)] + [(35, z) for z in (6, 7, 8, 10, 11, 12)]]
        ),
        "conts": [(2, 5, "chest", "battery"), (8, 13, "locker", "medkit"), (10, 5, "locker", "battery"),
                  (28, 5, "chest", "ammo"), (38, 12, "locker", "ROBOT"), (30, 5, "chest", "battery"),
                  (12, 17, "chest", "medkit"), (28, 24, "locker", "ROBOT"), (38, 18, "chest", "ammo"),
                  (30, 24, "locker", "medkit"), (38, 24, "locker", "ROBOT"), (26, 2, "locker", "battery")],
        "items": [],
        "cams": [(23, 1), (24, 1)],
        "tasks": [{"pos": (37, 9), "type": "hold", "key": "download", "need": None, "n": 0, "secs": 25}],
        "bodies": [(25, 3, 3), (14, 8, 0), (24, 11, 1), (19, 6, 2), (4, 9, 3), (7, 9, 0), (33, 9, 1), (36, 11, 2),
                   (20, 19, 3), (15, 23, 1), (34, 23, 2)],
        "notes": [(2, 12, 6), (36, 9, 7), (37, 22, 8)],
        "vents": [(20, 8), (12, 10), (26, 7), (34, 10), (16, 20), (26, 22), (34, 22), (4, 12)],
        "spawns": [],
        "puddles": [("ctrl", 0.05), ("arch", 0.08), ("hall", 0.04)],
        "scares": [((19, 8, 21, 9), "lights"), ((19, 13, 19, 13), "bang"), ((30, 8, 31, 10), "ambush"),
                   ((17, 17, 22, 18), "proto")],
        "dormant": [(22, 7), (24, 20), (14, 21), (26, 17), (31, 8)],
        "zones": ["hall", "arch", "srv", "ctrl", "board"],
        "base": 5,
    }


def _lv3():
    return {
        "rooms": {
            "lobby": (14, 1, 18, 3), "cam": (20, 1, 26, 3), "lab": (8, 5, 30, 12), "cradle": (1, 5, 6, 13),
            "clean": (32, 5, 37, 13), "proto": (10, 16, 30, 25), "decon": (1, 17, 8, 25), "office": (32, 17, 37, 25),
        },
        "corridors": [(19, 2, 19, 2), (16, 4, 16, 4), (7, 9, 7, 9), (31, 9, 31, 9), (19, 13, 19, 15), (9, 21, 9, 21), (31, 21, 31, 21)],
        "doors": [(19, 2, "d", None), (16, 4, "d", None), (7, 9, "d", None), (31, 9, "d", None), (19, 14, "d", None),
                  (9, 21, "d", None), (31, 21, "d", None)],
        "props": (
            [("M", (x, z)) for z in (7, 11) for x in (11, 12, 13, 14, 24, 25, 26, 27)]
            + [("p", c) for c in [(17, 7), (21, 7), (17, 11), (21, 11), (14, 20), (26, 20), (14, 24), (26, 24)]]
            + [("r", c) for c in [(2, 6), (3, 6), (5, 6), (2, 12), (3, 12), (5, 12), (33, 18), (34, 18), (36, 18), (35, 24), (36, 24)]]
            + [("x", c) for c in [(33, 6), (34, 6), (33, 12), (36, 12), (11, 17), (12, 17), (28, 17), (29, 17), (3, 19), (7, 24), (6, 24), (3, 24)]]
            + [("M", c) for c in [(19, 19), (20, 19), (21, 19), (19, 20), (20, 20), (21, 20), (19, 21), (20, 21), (21, 21)]]
        ),
        "conts": [(1, 6, "locker", "battery"), (1, 12, "locker", "ROBOT"), (6, 13, "locker", "medkit"), (8, 5, "chest", "ammo"),
                  (30, 5, "chest", "battery"), (37, 5, "locker", "medkit"), (37, 13, "locker", "ROBOT"), (32, 13, "chest", "ammo"),
                  (10, 25, "locker", "ROBOT"), (30, 25, "chest", "medkit"), (1, 25, "locker", "battery"), (37, 25, "locker", "ammo"),
                  (26, 2, "locker", "medkit")],
        "items": [],
        "cams": [(23, 1), (24, 1)],
        "tasks": [{"pos": (36, 9), "type": "hold", "key": "relay", "need": None, "n": 0, "secs": 22}],
        "bodies": [(22, 2, 1), (9, 6, 2), (28, 6, 0), (3, 9, 3), (4, 9, 1), (35, 7, 2), (19, 17, 0), (12, 22, 3), (28, 23, 1),
                   (4, 21, 2), (34, 22, 0)],
        "notes": [(2, 8, 9), (35, 12, 10), (21, 24, 11)],
        "vents": [(20, 9), (10, 12), (28, 12), (20, 22), (12, 18), (28, 18), (34, 9), (4, 12), (5, 22)],
        "spawns": [],
        "puddles": [("decon", 0.55), ("proto", 0.06), ("cradle", 0.08)],
        "scares": [((18, 7, 20, 9), "lights"), ((18, 16, 20, 17), "proto"), ((4, 8, 5, 10), "ambush"), ((34, 8, 35, 10), "bang")],
        "dormant": [(3, 8), (3, 10), (5, 9), (22, 18), (12, 20), (28, 21), (34, 21)],
        "zones": ["lab", "cradle", "proto", "decon", "office"],
        "base": 7,
    }


def _lv4():
    return {
        "rooms": {
            "lobby": (14, 1, 18, 3), "cam": (20, 1, 26, 3), "core": (8, 5, 30, 13), "vault": (1, 5, 6, 13),
            "east": (32, 5, 37, 13), "term": (12, 16, 28, 24), "sw": (1, 17, 8, 25), "se": (30, 17, 37, 25),
        },
        "corridors": [(19, 2, 19, 2), (16, 4, 16, 4), (7, 9, 7, 9), (31, 9, 31, 9), (19, 14, 19, 15), (9, 21, 11, 21), (29, 21, 29, 21)],
        "doors": [(19, 2, "d", None), (16, 4, "d", None), (7, 9, "d", None), (31, 9, "d", None), (19, 14, "d", None),
                  (10, 21, "d", None), (29, 21, "d", None)],
        "props": (
            [("M", (x, z)) for x in (17, 18, 19, 20, 21) for z in (8, 9, 10)]
            + [("p", c) for c in [(12, 6), (26, 6), (12, 12), (26, 12), (15, 18), (25, 18), (15, 23), (25, 23)]]
            + [("r", c) for c in [(2, 6), (3, 6), (5, 6), (2, 7), (3, 7), (2, 11), (3, 11), (5, 11), (5, 12), (33, 18), (34, 18), (36, 18),
                                  (36, 24), (35, 24)]]
            + [("x", c) for c in [(33, 6), (34, 6), (36, 12), (37, 12), (3, 19), (4, 19), (3, 23), (7, 24), (31, 24), (13, 17), (27, 17)]]
            + [("M", c) for c in [(2, 18), (2, 24), (8, 18), (36, 6), (37, 6), (37, 7)]]
        ),
        "conts": [(1, 7, "locker", "battery"), (1, 12, "chest", "medkit"), (8, 12, "locker", "ROBOT"), (8, 6, "chest", "ammo"),
                  (30, 6, "locker", "battery"), (37, 11, "chest", "ammo"), (32, 13, "locker", "ROBOT"), (12, 24, "locker", "medkit"),
                  (28, 17, "locker", "ROBOT"), (30, 24, "chest", "battery"), (37, 25, "locker", "ammo"), (1, 25, "locker", "medkit"),
                  (26, 2, "locker", "medkit")],
        "items": [],
        "cams": [(23, 1), (24, 1)],
        "tasks": [{"pos": (20, 23), "type": "terminal", "key": "terminal", "need": "wipekey", "n": 1, "secs": 40}],
        "bodies": [(25, 2, 3), (10, 6, 0), (28, 12, 2), (15, 11, 1), (4, 9, 3), (35, 8, 1), (20, 17, 0), (14, 22, 2), (34, 22, 3),
                   (5, 21, 1), (23, 12, 2)],
        "notes": [(2, 13, 12), (36, 10, 13), (23, 21, 14)],
        "vents": [(20, 6), (10, 8), (28, 8), (20, 20), (14, 19), (26, 19), (34, 8), (4, 10), (34, 22), (4, 22)],
        "spawns": [],
        "puddles": [("east", 0.35), ("sw", 0.2), ("core", 0.04)],
        "scares": [((18, 5, 20, 6), "lights"), ((18, 14, 19, 14), "proto"), ((31, 8, 32, 10), "ambush"), ((5, 8, 6, 10), "bang")],
        "dormant": [(11, 8), (27, 8), (3, 9), (34, 9), (16, 21), (24, 21), (34, 22), (5, 22)],
        "zones": ["core", "vault", "east", "term", "sw", "se"],
        "base": 8,
    }


def _build_level(idx, spec):
    rows = [["#"] * W for _ in range(H)]

    def fill(r):
        x0, z0, x1, z1 = r
        for z in range(z0, z1 + 1):
            for x in range(x0, x1 + 1):
                assert 0 < x < W - 1 and 0 < z < H - 1, f"kat {idx}: oda sınır dışı {r}"
                rows[z][x] = "."

    for r in spec["rooms"].values():
        fill(r)
    for r in spec["corridors"]:
        fill(r)

    def put(ch, c, what):
        x, z = c
        assert rows[z][x] == ".", f"kat {idx}: {what} {c} zemin değil ({rows[z][x]!r})"
        rows[z][x] = ch

    for ch, c in spec["props"]:
        put(ch, c, "prop")
    for x, z, kind, loot in spec["conts"]:
        put("c", (x, z), "container")
    for c in spec.get("cams", []):
        put("S", c, "cam")
    for t in spec["tasks"]:
        put("T", t["pos"], "task")
    for x, z, kind, need in spec["doors"]:
        put(kind, (x, z), "door")
    lift = LIFT
    put("L", lift, "lift")
    for c in spec["spawns"]:
        assert rows[c[1]][c[0]] == ".", f"kat {idx}: spawn {c}"
    for c, *_ in [(i[1],) for i in spec["items"]]:
        assert rows[c[1]][c[0]] == ".", f"kat {idx}: eşya {c} zemin değil"
    for x, z, v in spec["bodies"]:
        assert rows[z][x] == ".", f"kat {idx}: ceset {(x, z)} zemin değil"
    for x, z, n in spec["notes"]:
        assert rows[z][x] == ".", f"kat {idx}: not {(x, z)} zemin değil"
    for c in spec["vents"] + spec["dormant"]:
        assert rows[c[1]][c[0]] == ".", f"kat {idx}: havalandırma/robot {c} zemin değil"

    rnd = random.Random(7000 + idx)
    puddles = []
    for room, dens in spec["puddles"]:
        x0, z0, x1, z1 = spec["rooms"][room]
        for z in range(z0, z1 + 1):
            for x in range(x0, x1 + 1):
                if rows[z][x] == "." and rnd.random() < dens:
                    puddles.append((x, z))
    # raf eşyaları: cephane/pil/ilk yardım rafların üzerinde durur (E ile alınır)
    racks = [(x, z) for z in range(H) for x in range(W) if rows[z][x] == "r"]
    rr = random.Random(8100 + idx)
    rr.shuffle(racks)
    shelf = []
    types = ["ammo", "ammo", "ammo", "battery", "medkit"]
    rr.shuffle(types)
    for typ, (x, z) in zip(types, racks):
        shelf.append((typ, x, z, rr.choice((1.0, 1.7))))
    out = dict(spec)
    out["shelf"] = shelf
    out["idx"] = idx
    out["rows"] = ["".join(r) for r in rows]
    out["puddle_cells"] = puddles
    return out


_CACHE = None


def build_levels():
    global _CACHE
    if _CACHE is None:
        _CACHE = [_build_level(i, s) for i, s in enumerate((_lv0(), _lv1(), _lv2(), _lv3(), _lv4()))]
    return _CACHE


NUM_NOTES = 15


# ---- dolap / sandık çarpışma kutusu (istemci shared.js ile birebir aynı hesap)
CONT_DIMS = {"locker": (3.2, 0.95, 0.45), "chest": (2.2, 1.2, 0.75)}   # duvar boyu, derinlik, duvara uzaklık payı


def open_side(rows, cx, cz):
    """Hücrenin açık (yürünebilir) tarafına bakan birim yön."""
    def floor(x, z):
        return 0 <= z < len(rows) and 0 <= x < len(rows[0]) and rows[z][x] in ".L"
    best, bs = (0, 1), -1.0
    for dx, dz in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        sc = 0.0
        if floor(cx + dx, cz + dz):
            sc += 2
        if floor(cx + 2 * dx, cz + 2 * dz):
            sc += 1
        if not floor(cx - dx, cz - dz):
            sc += 1.5
        if sc > bs:
            bs, best = sc, (dx, dz)
    return best


def cont_box(rows, cx, cz, kind):
    """(x0, z0, x1, z1) dünya koordinatlarında kutu; duvara yaslı."""
    length, depth, pad = CONT_DIMS.get(kind, CONT_DIMS["chest"])
    fx, fz = open_side(rows, cx, cz)
    mx = (cx + 0.5) * CS - fx * (CS / 2 - pad)
    mz = (cz + 0.5) * CS - fz * (CS / 2 - pad)
    hx, hz = (length / 2, depth / 2) if fz != 0 else (depth / 2, length / 2)
    return (mx - hx, mz - hz, mx + hx, mz + hz)


# ---- raf çarpışma kutusu (istemci shared.js rackBox ile aynı): raf hücrenin ortasında ince bir şerit
RACK_LONG, RACK_DEPTH = 3.68, 0.6


def rack_long_x(rows, cx, cz):
    """Raf uzun ekseni x boyunca mı? (yanında başka raf varsa evet)"""
    return (cx > 0 and rows[cz][cx - 1] == "r") or (cx + 1 < len(rows[0]) and rows[cz][cx + 1] == "r")


def rack_box(rows, cx, cz):
    mx, mz = (cx + 0.5) * CS, (cz + 0.5) * CS
    hx, hz = (RACK_LONG / 2, RACK_DEPTH / 2) if rack_long_x(rows, cx, cz) else (RACK_DEPTH / 2, RACK_LONG / 2)
    return (mx - hx, mz - hz, mx + hx, mz + hz)
