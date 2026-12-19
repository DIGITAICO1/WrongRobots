"""Fabrika haritası: ızgara (grid) tabanlı. Hem sunucu (robot yapay zekası, çarpışma)
hem de istemci (render) aynı ızgarayı kullanır.

Dünya koordinatları: x ve z metre; hücre (cx, cz) -> x in [cx*CS, (cx+1)*CS).
"""
import heapq
import math

CS = 4.0          # bir hücrenin kenarı (metre)
WALL_H = 3.6      # duvar yüksekliği
SOLID = set("#xGTD")   # duvar, kasa, jeneratör, terminal, kapı (açılana kadar)

# --- Oda yerleşimi (x0, z0, x1, z1) -- sınırlar dahil ---------------------------------------
ROOMS = {
    "bay":      (1, 18, 8, 24),    # yükleme rampası (başlangıç)
    "corA":     (4, 13, 5, 17),
    "maint":    (1, 8, 9, 12),     # bakım koridoru
    "assembly": (1, 1, 12, 6),     # montaj salonu
    "doorMA":   (5, 7, 6, 7),
    "corMH":    (10, 10, 12, 11),
    "hub":      (13, 9, 22, 16),   # merkez salon (jeneratör)
    "corBH1":   (9, 21, 14, 22),
    "corBH2":   (13, 17, 14, 20),
    "furn":     (25, 9, 33, 15),   # fırın / soğutma
    "corHF":    (23, 12, 24, 13),
    "stor":     (24, 17, 33, 24),  # depo
    "corFS":    (28, 16, 29, 16),
    "corHS1":   (21, 17, 22, 18),
    "corHS2":   (21, 19, 23, 20),
    "ante":     (15, 2, 21, 6),    # kontrol odası ön salonu
    "gateCor":  (17, 7, 18, 8),
    "ctrl":     (23, 1, 34, 6),    # kontrol odası
    "doorAC":   (22, 3, 22, 4),
}

# Robotların başlangıçta yerleşebileceği odalar (başlangıç rampası ve kontrol odası hariç)
ROBOT_ZONES = ["assembly", "maint", "hub", "furn", "stor", "corMH", "corBH1"]

# --- Nesneler -----------------------------------------------------------------------------
CRATES = [
    (6, 19), (7, 19), (5, 23), (6, 23),                         # rampa
    (3, 3), (4, 3), (8, 2), (9, 2), (8, 5), (9, 5), (5, 5), (11, 3),   # montaj
    (3, 10), (7, 9), (7, 11),                                   # bakım
    (15, 11), (20, 13), (15, 14), (19, 10), (20, 15),           # merkez
    (27, 11), (30, 13), (28, 10), (31, 14),                     # fırın
    (26, 19), (27, 19), (26, 22), (29, 20), (30, 22), (28, 23), (31, 19),  # depo
    (16, 3), (20, 4),                                           # ön salon
    (26, 3), (27, 3), (30, 5), (25, 5),                         # kontrol odası
]
GENERATOR = (17, 12)
TERMINAL = (33, 3)
GATE = [(17, 7), (18, 7)]
FUSES = [(2, 2), (32, 10), (32, 23)]
SPAWNS = [(2, 21), (3, 21), (2, 22), (3, 22), (2, 23), (3, 23)]
AMMO = [(8, 19), (2, 9), (14, 15), (26, 14), (25, 21), (18, 4), (11, 5)]
MEDS = [(8, 24), (21, 10), (25, 18), (16, 6), (7, 3)]
NOTES = [(2, 12), (33, 18), (34, 2)]   # hikaye notları (0, 1, 2)
VENTS = [(14, 10), (21, 15), (11, 2), (32, 14), (25, 23), (24, 2), (16, 5)]

W, H = 36, 26


def build_rows():
    g = [["#"] * W for _ in range(H)]
    for (x0, z0, x1, z1) in ROOMS.values():
        for z in range(z0, z1 + 1):
            for x in range(x0, x1 + 1):
                g[z][x] = "."

    def put(ch, cx, cz):
        assert g[cz][cx] == ".", f"{ch} için hücre ({cx},{cz}) zemin değil"
        g[cz][cx] = ch

    for c in CRATES:
        put("x", *c)
    put("G", *GENERATOR)
    put("T", *TERMINAL)
    for c in GATE:
        put("D", *c)
    for i, c in enumerate(FUSES):
        put(str(i + 1), *c)
    for c in SPAWNS:
        put("S", *c)
    for c in AMMO:
        put("a", *c)
    for c in MEDS:
        put("m", *c)
    for i, c in enumerate(NOTES):
        put("uvw"[i], *c)
    for c in VENTS:
        put("r", *c)
    return ["".join(r) for r in g]


class GameMap:
    def __init__(self, rows=None):
        self.rows = rows or build_rows()
        self.H = len(self.rows)
        self.W = len(self.rows[0])
        self.solid = bytearray(self.W * self.H)
        self.floor_cells = []
        self.gate_cells = []
        self.gate_open = False
        self.fuses = [None] * 3
        self.spawns = []
        self.ammo = []
        self.meds = []
        self.notes = [None] * 3
        self.vents = []
        self.generator = None
        self.terminal = None
        clean = []
        for cz, row in enumerate(self.rows):
            out = []
            for cx, ch in enumerate(row):
                if ch in SOLID:
                    self.solid[cz * self.W + cx] = 1
                pos = self.center(cx, cz)
                if ch == "D":
                    self.gate_cells.append((cx, cz))
                elif ch == "G":
                    self.generator = pos
                elif ch == "T":
                    self.terminal = pos
                elif ch in "123":
                    self.fuses[int(ch) - 1] = pos
                elif ch == "S":
                    self.spawns.append(pos)
                elif ch == "a":
                    self.ammo.append(pos)
                elif ch == "m":
                    self.meds.append(pos)
                elif ch in "uvw":
                    self.notes["uvw".index(ch)] = pos
                elif ch == "r":
                    self.vents.append(pos)
                if ch not in SOLID:
                    self.floor_cells.append((cx, cz))
                out.append(ch if ch in "#xGTD" else ".")
            clean.append("".join(out))
        self.clean_rows = clean

    # --- Temel yardımcılar ---------------------------------------------------------------
    @staticmethod
    def center(cx, cz):
        return ((cx + 0.5) * CS, (cz + 0.5) * CS)

    @staticmethod
    def cell(x, z):
        return (int(math.floor(x / CS)), int(math.floor(z / CS)))

    def is_solid(self, cx, cz):
        if cx < 0 or cz < 0 or cx >= self.W or cz >= self.H:
            return True
        return self.solid[cz * self.W + cx] == 1

    def open_gate(self):
        self.gate_open = True
        for (cx, cz) in self.gate_cells:
            self.solid[cz * self.W + cx] = 0

    def collides(self, x, z, r):
        x0 = int(math.floor((x - r) / CS))
        x1 = int(math.floor((x + r) / CS))
        z0 = int(math.floor((z - r) / CS))
        z1 = int(math.floor((z + r) / CS))
        for cz in range(z0, z1 + 1):
            for cx in range(x0, x1 + 1):
                if self.is_solid(cx, cz):
                    return True
        return False

    def slide(self, x, z, dx, dz, r):
        """(x,z) noktasını (dx,dz) kadar kaydır; duvara çarpınca eksen eksen kay."""
        nx = x + dx
        if self.collides(nx, z, r):
            nx = x
        nz = z + dz
        if self.collides(nx, nz, r):
            nz = z
        return nx, nz

    def los(self, x0, z0, x1, z1):
        """İki nokta arasında duvar yoksa True (hücreler 4 m olduğu için 1.5 m adım yeterli)."""
        dx, dz = x1 - x0, z1 - z0
        d = math.hypot(dx, dz)
        if d < 0.01:
            return True
        n = int(d / 1.5) + 1
        for i in range(1, n + 1):
            t = i / n
            cx, cz = self.cell(x0 + dx * t, z0 + dz * t)
            if self.is_solid(cx, cz):
                return False
        return True

    def walkable_line(self, x0, z0, x1, z1, r):
        dx, dz = x1 - x0, z1 - z0
        d = math.hypot(dx, dz)
        n = int(d / 0.8) + 1
        for i in range(1, n + 1):
            t = i / n
            if self.collides(x0 + dx * t, z0 + dz * t, r):
                return False
        return True

    def ray_wall(self, ox, oz, dx, dz, max_d):
        """Yatay (x,z) düzleminde ışının ilk duvara kadar uzaklığı."""
        h = math.hypot(dx, dz)
        if h < 1e-6:
            return max_d
        dx, dz = dx / h, dz / h
        d = 0.0
        while d < max_d:
            d += 0.5
            cx, cz = self.cell(ox + dx * d, oz + dz * d)
            if self.is_solid(cx, cz):
                return max(0.0, d - 0.5)
        return max_d

    # --- Yol bulma (A*) ------------------------------------------------------------------
    def find_path(self, sx, sz, gx, gz, max_nodes=1200):
        start = self.cell(sx, sz)
        goal = self.cell(gx, gz)
        if self.is_solid(*goal):
            goal = self._nearest_free(goal)
            if goal is None:
                return []
        if self.is_solid(*start):
            start = self._nearest_free(start)
            if start is None:
                return []
        if start == goal:
            return [(gx, gz)]
        W = self.W

        def h(c):
            dx, dz = abs(c[0] - goal[0]), abs(c[1] - goal[1])
            return (dx + dz) + (1.41421356 - 2) * min(dx, dz)

        open_heap = [(h(start), 0.0, start)]
        came = {}
        gscore = {start: 0.0}
        closed = set()
        nodes = 0
        found = False
        while open_heap and nodes < max_nodes:
            _, g, cur = heapq.heappop(open_heap)
            if cur in closed:
                continue
            closed.add(cur)
            nodes += 1
            if cur == goal:
                found = True
                break
            cx, cz = cur
            for ox, oz in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
                nx, nz = cx + ox, cz + oz
                if self.is_solid(nx, nz):
                    continue
                if ox and oz and (self.is_solid(cx + ox, cz) or self.is_solid(cx, cz + oz)):
                    continue
                ng = g + (1.41421356 if ox and oz else 1.0)
                nb = (nx, nz)
                if ng < gscore.get(nb, 1e9):
                    gscore[nb] = ng
                    came[nb] = cur
                    heapq.heappush(open_heap, (ng + h(nb), ng, nb))
        if not found:
            return []
        cells = [goal]
        while cells[-1] != start:
            cells.append(came[cells[-1]])
        cells.reverse()
        pts = [self.center(cx, cz) for (cx, cz) in cells[1:]]
        if pts:
            pts[-1] = (gx, gz) if not self.is_solid(*self.cell(gx, gz)) else pts[-1]
        return pts

    def _nearest_free(self, c):
        for rad in range(1, 4):
            for dz in range(-rad, rad + 1):
                for dx in range(-rad, rad + 1):
                    if not self.is_solid(c[0] + dx, c[1] + dz):
                        return (c[0] + dx, c[1] + dz)
        return None

    # --- İstemciye gönderilecek tanım ----------------------------------------------------
    def client_info(self):
        r = lambda p: [round(p[0], 2), round(p[1], 2)]
        return {
            "cs": CS,
            "wh": WALL_H,
            "rows": self.clean_rows,
            "gate": [list(c) for c in self.gate_cells],
            "gen": r(self.generator),
            "term": r(self.terminal),
            "fuses": [r(p) for p in self.fuses],
            "ammo": [r(p) for p in self.ammo],
            "meds": [r(p) for p in self.meds],
            "notes": [r(p) for p in self.notes],
        }


def room_cells(name):
    x0, z0, x1, z1 = ROOMS[name]
    return [(x, z) for z in range(z0, z1 + 1) for x in range(x0, x1 + 1)]


def ascii_preview(rows=None):
    return "\n".join(rows or build_rows())
