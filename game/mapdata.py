"""Tek bir katın çalışma zamanı haritası: çarpışma, görüş hattı, yol bulma, kapılar."""
import heapq
import math

from .levels import CS, STATIC_SOLID, W as LW, H as LH, cont_box, rack_box


class GameMap:
    def __init__(self, level, doors):
        self.level = level["idx"]
        self.rows = level["rows"]
        self.H = len(self.rows)
        self.W = len(self.rows[0])
        self.static = bytearray(self.W * self.H)     # kalıcı katı hücreler
        self.solid = bytearray(self.W * self.H)      # kapılar dahil anlık katı hücreler
        self.door_at = {}
        self.puddles = set(level["puddle_cells"])
        self.floor_cells = []
        self.boxes = [cont_box(self.rows, c[0], c[1], c[2]) for c in level.get("conts", [])]
        self.rackcell = set()
        for cz, row in enumerate(self.rows):
            for cx, ch in enumerate(row):
                if ch == "r":
                    self.rackcell.add((cx, cz))
                    self.boxes.append(rack_box(self.rows, cx, cz))
                i = cz * self.W + cx
                if ch in STATIC_SOLID:
                    self.static[i] = 1
                    self.solid[i] = 1
                else:
                    self.floor_cells.append((cx, cz))
        for d in doors:
            if d["lv"] == self.level:
                self.door_at[(d["cx"], d["cz"])] = d
                self.solid[d["cz"] * self.W + d["cx"]] = 0 if d["open"] else 1
                if (d["cx"], d["cz"]) in self.floor_cells:
                    self.floor_cells.remove((d["cx"], d["cz"]))
        self.floor_cells = [c for c in self.floor_cells if self.rows[c[1]][c[0]] in ".L"]

    # ---- temel yardımcılar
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

    def set_door(self, door, open_):
        self.solid[door["cz"] * self.W + door["cx"]] = 0 if open_ else 1

    def in_water(self, x, z):
        return self.cell(x, z) in self.puddles

    def collides(self, x, z, r):
        x0 = int(math.floor((x - r) / CS)); x1 = int(math.floor((x + r) / CS))
        z0 = int(math.floor((z - r) / CS)); z1 = int(math.floor((z + r) / CS))
        for cz in range(z0, z1 + 1):
            for cx in range(x0, x1 + 1):
                if self.is_solid(cx, cz) and (cx, cz) not in self.rackcell:
                    return True
        for (bx0, bz0, bx1, bz1) in self.boxes:
            qx = min(max(x, bx0), bx1)
            qz = min(max(z, bz0), bz1)
            if (x - qx) ** 2 + (z - qz) ** 2 < r * r:
                return True
        return False

    def slide(self, x, z, dx, dz, r):
        nx = x + dx
        if self.collides(nx, z, r):
            nx = x
        nz = z + dz
        if self.collides(nx, nz, r):
            nz = z
        return nx, nz

    def los(self, x0, z0, x1, z1):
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

    # ---- yol bulma (robotlar kilitsiz kapıları açabilir)
    def passable(self, cx, cz):
        if cx < 0 or cz < 0 or cx >= self.W or cz >= self.H:
            return False
        if self.static[cz * self.W + cx]:
            return False
        d = self.door_at.get((cx, cz))
        if d is not None and not d["open"]:
            return d["kind"] == "d" and not d["locked"]
        return True

    def _nearest_free(self, c):
        for rad in range(1, 4):
            for dz in range(-rad, rad + 1):
                for dx in range(-rad, rad + 1):
                    if self.passable(c[0] + dx, c[1] + dz):
                        return (c[0] + dx, c[1] + dz)
        return None

    def find_path(self, sx, sz, gx, gz, max_nodes=1500):
        start = self.cell(sx, sz)
        goal = self.cell(gx, gz)
        if not self.passable(*goal):
            goal = self._nearest_free(goal)
            if goal is None:
                return []
        if not self.passable(*start):
            start = self._nearest_free(start)
            if start is None:
                return []
        if start == goal:
            return [(gx, gz)]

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
                if not self.passable(nx, nz):
                    continue
                if ox and oz and (not self.passable(cx + ox, cz) or not self.passable(cx, cz + oz)):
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
        if pts and self.passable(*self.cell(gx, gz)) and not self.is_solid(*self.cell(gx, gz)):
            pts[-1] = (gx, gz)
        return pts


def room_cells(level, name):
    x0, z0, x1, z1 = level["rooms"][name]
    return [(x, z) for z in range(z0, z1 + 1) for x in range(x0, x1 + 1) if level["rows"][z][x] == "."]
