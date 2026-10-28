export type Side = "left" | "right";
type Box = { left: number; top: number; right: number; bottom: number };
type Point = { x: number; y: number; corner: boolean };
type Unit = readonly [u: number, v: number, corner?: boolean];
type Sketch = ReturnType<typeof sketch>;
type Shape = {
  width: number;
  height: number;
  fixed?: boolean;
  draw(sketch: Sketch, side: Side): void;
};
type Position = "after" | "over" | "overEnd" | "overCenter";
type Mark = { box: Box; sides: Side[]; shape: Shape };
type Page = ReturnType<typeof measure>;
type Card = { exit: Side; marks(page: Page, slide: HTMLElement): (Mark | null)[] };

const EDGE = { left: 2.2, right: 97.8 } satisfies Record<Side, number>;
const CLEAR = 1.6;
const REACH = 50;
const SCALES = [1, 0.85, 0.7, 0.55];
const CONTROLS: Box = { left: 64, top: 0, right: 100, bottom: 16 };
const SOLIDS =
  "img, canvas, .wrapped-record, .wrapped-month i, .wrapped-histogram i, .wrapped-calendar, .wrapped-genres i, .wrapped-artists-blank, .wrapped-eq";

function random(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

const round = (value: number) => Math.round(value * 100) / 100;

function smooth(points: Point[]) {
  let d = `M${round(points[0].x)} ${round(points[0].y)}`;
  for (let index = 0; index < points.length - 1; index++) {
    const [from, to] = [points[index], points[index + 1]];
    const before = from.corner || index === 0 ? from : points[index - 1];
    const after = to.corner || index + 2 >= points.length ? to : points[index + 2];
    d += `C${round(from.x + (to.x - before.x) / 6)} ${round(from.y + (to.y - before.y) / 6)} ${round(to.x - (after.x - from.x) / 6)} ${round(to.y - (after.y - from.y) / 6)} ${round(to.x)} ${round(to.y)}`;
  }
  return d;
}

function createPen(x: number, y: number, next: () => number) {
  let points: Point[] = [{ x, y, corner: true }];
  const shake = (amount: number) => (next() - 0.5) * amount;
  const pen = {
    at: () => points[points.length - 1],
    to(x: number, y: number, bend = 0.1, corner = false, wobble = 1) {
      const from = pen.at();
      const [dx, dy] = [x - from.x, y - from.y];
      const steps = Math.max(2, Math.round(Math.hypot(dx, dy) / 5));
      const [cx, cy] = [(from.x + x) / 2 - dy * bend, (from.y + y) / 2 + dx * bend];
      for (let step = 1; step < steps; step++) {
        const t = step / steps;
        const [a, b, c] = [(1 - t) ** 2, 2 * (1 - t) * t, t * t];
        points.push({
          x: a * from.x + b * cx + c * x + shake(wobble),
          y: a * from.y + b * cy + c * y + shake(wobble),
          corner: false,
        });
      }
      points.push({ x, y, corner });
    },
    trace(path: Point[], wobble: number) {
      for (const point of path)
        points.push({ ...point, x: point.x + shake(wobble), y: point.y + shake(wobble) });
    },
    cut() {
      const d = smooth(points);
      points = [{ ...pen.at(), corner: true }];
      return d;
    },
  };
  return pen;
}

type Pen = ReturnType<typeof createPen>;

function sketch(pen: Pen, box: Box, mirror: boolean) {
  const width = box.right - box.left;
  const x = (u: number) => (mirror ? box.right - u * width : box.left + u * width);
  const y = (v: number) => box.top + v * (box.bottom - box.top);
  return {
    stroke(points: readonly Unit[], { bend = 0.02, wobble = 0.4, corners = true } = {}) {
      points.forEach(([u, v, corner = corners], index) =>
        pen.to(x(u), y(v), index ? bend : 0.1, corner, index ? wobble : 1),
      );
    },
    trace(points: readonly Unit[], wobble = 0.6) {
      const [[u, v, corner = false], ...rest] = points;
      pen.to(x(u), y(v), 0.15, corner);
      pen.trace(
        rest.map(([u, v, corner = false]) => ({ x: x(u), y: y(v), corner })),
        wobble,
      );
    },
  };
}

function ring(
  u: number,
  v: number,
  radius: number,
  { turns = 1.15, from = Math.PI, dir = 1, grow = 0.08, squash = 1 } = {},
): Unit[] {
  const steps = Math.round(turns * 30);
  return Array.from({ length: steps + 1 }, (_, step) => {
    const t = step / steps;
    const angle = from + dir * t * turns * 2 * Math.PI;
    const size = radius * (1 + grow * (t - 0.5));
    return [u + Math.cos(angle) * size, v + Math.sin(angle) * size * squash];
  });
}

const star: Shape = {
  width: 16,
  height: 16,
  draw: (s) =>
    s.stroke(
      Array.from({ length: 6 }, (_, index) => {
        const angle = -Math.PI / 2 + (index * 4 * Math.PI) / 5;
        return [0.5 + Math.cos(angle) / 2, 0.5 + Math.sin(angle) / 2];
      }),
    ),
};

const bolt: Shape = {
  width: 10,
  height: 17,
  draw: (s) =>
    s.stroke([
      [0.85, 0],
      [0.15, 0.52],
      [0.9, 0.48],
      [0.05, 1],
    ]),
};

const spiral: Shape = {
  width: 13,
  height: 13,
  draw: (s) =>
    s.trace(
      Array.from({ length: 61 }, (_, step) => {
        const t = step / 60;
        const angle = t * 2.3 * 2 * Math.PI;
        const size = 0.5 * (1 - t * 0.85);
        return [0.5 + Math.cos(angle) * size, 0.5 + Math.sin(angle) * size];
      }),
      0.4,
    ),
};

const heart: Shape = {
  width: 9,
  height: 8,
  draw: (s) =>
    s.trace(
      [
        [0.5, 1, true],
        [0, 0.45],
        [0.09, 0.08],
        [0.35, 0],
        [0.5, 0.25, true],
        [0.65, 0],
        [0.91, 0.08],
        [1, 0.45],
        [0.5, 1, true],
      ],
      0.3,
    ),
};

const crown: Shape = {
  width: 21,
  height: 15,
  draw: (s) =>
    s.stroke([
      [0.91, 1],
      [1, 0.2],
      [0.75, 0.61],
      [0.5, 0],
      [0.25, 0.61],
      [0, 0.2],
      [0.09, 1],
      [0.91, 1],
    ]),
};

const anarchy: Shape = {
  width: 21,
  height: 21,
  draw(s) {
    s.trace(ring(0.5, 0.5, 0.5, { from: -0.1 * Math.PI, turns: 1.08 }));
    s.stroke([
      [0.2, 0.91],
      [0.5, 0.07],
      [0.8, 0.91],
    ]);
    s.stroke([
      [0.71, 0.64],
      [0.3, 0.64],
    ]);
  },
};

const flame: Shape = {
  width: 10,
  height: 17,
  draw: (s) =>
    s.stroke(
      [
        [0.91, 1, true],
        [1, 0.53],
        [0.83, 0.24, true],
        [0.66, 0.62, true],
        [0.47, 0, true],
        [0.24, 0.56, true],
        [0.08, 0.32, true],
        [0, 0.7],
        [0.07, 1, true],
      ],
      { bend: 0.06, wobble: 0.3, corners: false },
    ),
};

const sparkle: Shape = {
  width: 9,
  height: 9,
  draw: (s) =>
    s.stroke(
      [
        [0.5, 0],
        [0.61, 0.39],
        [1, 0.5],
        [0.61, 0.61],
        [0.5, 1],
        [0.39, 0.61],
        [0, 0.5],
        [0.39, 0.39],
        [0.5, 0],
      ],
      { wobble: 0.15 },
    ),
};

const notes: Shape = {
  width: 11,
  height: 12,
  draw(s) {
    const head = { from: 0, turns: 1.8, grow: -0.7, squash: 0.65 };
    s.trace(ring(0.8, 0.78, 0.15, head), 0.2);
    s.stroke([
      [0.94, 0.04],
      [0.34, 0.14],
      [0.34, 0.84],
    ]);
    s.trace(ring(0.2, 0.86, 0.15, head), 0.2);
  },
};

const clock = (hour: number): Shape => ({
  width: 18,
  height: 18,
  fixed: true,
  draw(s, side) {
    const angle = ((hour % 12) / 12) * 2 * Math.PI;
    s.trace(
      ring(0.5, 0.5, 0.5, {
        from: side === "left" ? Math.PI : 0,
        dir: side === "left" ? 1 : -1,
        turns: 1.06,
      }),
    );
    s.stroke(
      [
        [0.5, 0.5],
        [0.5, 0.14],
        [0.5, 0.5],
        [0.5 + Math.sin(angle) * 0.3, 0.5 - Math.cos(angle) * 0.3],
      ],
      { wobble: 0.15 },
    );
  },
});

const overlaps = (a: Box, b: Box, pad: number) =>
  a.left < b.right + pad &&
  b.left < a.right + pad &&
  a.top < b.bottom + pad &&
  b.top < a.bottom + pad;

function rows(boxes: Box[]) {
  const lines: Box[] = [];
  for (const box of [...boxes].sort((a, b) => a.top - b.top)) {
    const line = lines.find(
      (line) =>
        Math.min(line.bottom, box.bottom) - Math.max(line.top, box.top) >
        Math.min(line.bottom - line.top, box.bottom - box.top) / 2,
    );
    if (!line) lines.push({ ...box });
    else
      Object.assign(line, {
        left: Math.min(line.left, box.left),
        top: Math.min(line.top, box.top),
        right: Math.max(line.right, box.right),
        bottom: Math.max(line.bottom, box.bottom),
      });
  }
  return lines;
}

function spot(target: Box, position: Position, width: number, height: number): Box {
  const middle = (target.top + target.bottom) / 2;
  const [left, top] =
    position === "after"
      ? [Math.max(target.right + 3.5, EDGE.right - REACH - width), middle - height / 2]
      : position === "over"
        ? [target.left + 1, target.top - 2.5 - height]
        : position === "overEnd"
          ? [94 - width, target.top - 2.5 - height]
          : [(target.left + target.right - width) / 2, target.top - 2 - height];
  return { left, top, right: left + width, bottom: top + height };
}

function ink(
  context: CanvasRenderingContext2D | null,
  style: CSSStyleDeclaration,
  content: string,
) {
  if (!context) return [0, 1];
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const metrics = context.measureText(content);
  const line = metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
  if (!line) return [0, 1];
  return [
    Math.max(0, metrics.fontBoundingBoxAscent - metrics.actualBoundingBoxAscent) / line,
    Math.min(line, metrics.fontBoundingBoxAscent + metrics.actualBoundingBoxDescent) / line,
  ];
}

function texts(slide: HTMLElement) {
  const found: { node: Node; parent: HTMLElement; content: string }[] = [];
  const walker = document.createTreeWalker(slide, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    const content = node.textContent?.trim();
    if (parent && content && !parent.closest(".sr-only")) found.push({ node, parent, content });
  }
  return found;
}

function measure(slide: HTMLElement) {
  const frame = slide.getBoundingClientRect();
  const unit = frame.width / 100;
  const height = frame.height / unit;
  const local = (rect: Box): Box => ({
    left: (rect.left - frame.left) / unit,
    top: (rect.top - frame.top) / unit,
    right: (rect.right - frame.left) / unit,
    bottom: (rect.bottom - frame.top) / unit,
  });
  const text = new Map<Element, Box[]>();
  const range = document.createRange();
  const context = document.createElement("canvas").getContext("2d");
  for (const { node, parent, content } of texts(slide)) {
    const clip = parent.getBoundingClientRect();
    const [above, below] = ink(context, getComputedStyle(parent), content);
    range.selectNodeContents(node);
    const boxes = [...range.getClientRects()].flatMap((rect) => {
      const left = Math.max(rect.left, clip.left);
      const right = Math.min(rect.right, clip.right);
      const top = rect.top + rect.height * above;
      const bottom = rect.top + rect.height * below;
      return right > left ? [local({ left, right, top, bottom })] : [];
    });
    text.set(parent, [...(text.get(parent) ?? []), ...boxes]);
  }
  const blocks = [
    CONTROLS,
    ...[...text.values()].flat(),
    ...[...slide.querySelectorAll(SOLIDS)].map((element) => local(element.getBoundingClientRect())),
  ];
  const taken: Box[] = [];
  const clear = (box: Box, pad: number) =>
    ![...blocks, ...taken].some((block) => overlaps(block, box, pad));
  const inside = (box: Box) =>
    box.left >= 4.5 && box.right <= 95.5 && box.top >= 7 && box.bottom <= height - 3;
  const corridor = (box: Box, side: Side) =>
    side === "left"
      ? { ...box, left: 0, right: box.left }
      : { ...box, left: box.right, right: 100 };
  const reach = (box: Box, side: Side) =>
    Math.abs(EDGE[side] - (side === "left" ? box.left : box.right)) <= REACH &&
    clear(corridor(box, side), 0.4);

  return {
    height,
    taken,
    blocks,
    line(selector: string, element = 0, line = 0) {
      const target = slide.querySelectorAll(selector)[element];
      if (!target) return undefined;
      return rows(
        [...text].flatMap(([parent, boxes]) => (target.contains(parent) ? boxes : [])),
      ).at(line);
    },
    box(selector: string) {
      const target = slide.querySelector(selector);
      return target ? local(target.getBoundingClientRect()) : undefined;
    },
    near(shape: Shape, ...options: [Box | undefined, Position][]): Mark | null {
      for (const [target, position] of options) {
        if (!target) continue;
        for (const scale of SCALES) {
          const box = spot(target, position, shape.width * scale, shape.height * scale);
          if (!inside(box) || !clear(box, CLEAR)) continue;
          const sides = (["right", "left"] as const).filter((side) => reach(box, side));
          if (!sides.length) continue;
          taken.push(box);
          return { box, sides, shape };
        }
      }
      return null;
    },
  };
}

function settle<T>(slide: HTMLElement, read: () => T) {
  const measured = new Set<Element>();
  for (const element of [
    ...slide.querySelectorAll(SOLIDS),
    ...texts(slide).map(({ parent }) => parent),
  ])
    for (let at: Element | null = element; at && at !== slide; at = at.parentElement)
      measured.add(at);
  const moving = [...measured]
    .flatMap((element) => element.getAnimations())
    .flatMap((animation) => {
      const end = animation.effect?.getComputedTiming().endTime;
      const time = animation.currentTime;
      return typeof end === "number" && Number.isFinite(end) && time !== null
        ? [{ animation, end, time }]
        : [];
    });
  for (const { animation, end } of moving) animation.currentTime = end;
  try {
    return read();
  } finally {
    for (const { animation, time } of moving) animation.currentTime = time;
  }
}

function bands(page: Page) {
  const spans = [...page.blocks, ...page.taken]
    .filter((block) => block.right > EDGE.left && block.left < EDGE.right)
    .map((block) => [block.top, block.bottom] as const)
    .sort((a, b) => a[0] - b[0]);
  const free: number[] = [];
  let cursor = 15;
  for (const [top, bottom] of [...spans, [page.height - 1.5, page.height] as const]) {
    if (top - cursor >= 5) free.push((cursor + top) / 2);
    cursor = Math.max(cursor, bottom);
  }
  return free;
}

function route(page: Page, marks: Mark[], enter: Side, exit: Side, seed: number) {
  const bottom = page.height + 4;
  const pen = createPen(EDGE[enter], bottom, random(seed));
  const free = bands(page);
  let side = enter;
  const open = (which: Side, from: number, to: number) => {
    const strip = which === "left" ? { left: 0, right: 4.5 } : { left: 95.5, right: 100 };
    const span = { ...strip, top: Math.min(from, to), bottom: Math.max(from, to) };
    return !page.blocks.some((block) => overlaps(block, span, 0));
  };
  const along = (y: number) =>
    pen.to(EDGE[side], y, (side === "left" ? 0.012 : -0.012) * Math.sign(y - pen.at().y));
  const cross = (toward: number) => {
    const from = pen.at().y;
    const middle = (from + toward) / 2;
    const travel = (y: number) => Math.abs(y - from) + Math.abs(y - toward);
    const [band] = [...free].sort(
      (a, b) => travel(a) - travel(b) || Math.abs(a - middle) - Math.abs(b - middle),
    );
    const other = side === "left" ? "right" : "left";
    const under = open(side, from, bottom) && open(other, bottom, toward);
    const y =
      band === undefined || (under && travel(band) > Math.abs(from - toward) + 1) ? bottom : band;
    along(y);
    pen.to(EDGE[other], y, 0.008);
    side = other;
  };

  for (const mark of [...marks].sort((a, b) => b.box.bottom - a.box.bottom)) {
    const y = (mark.box.top + mark.box.bottom) / 2;
    if (!mark.sides.includes(side)) cross(y);
    along(y);
    mark.shape.draw(sketch(pen, mark.box, side === "left" && !mark.shape.fixed), side);
    pen.to(EDGE[side], y, -0.08);
  }
  const body = pen.cut();
  if (side !== exit) cross(pen.at().y);
  along(bottom);
  return { body, exit: pen.cut() };
}

const CARDS = {
  minutes: {
    exit: "left",
    marks: (page) => [
      page.near(bolt, [page.line(".wrapped-word"), "after"]),
      page.near(spiral, [page.line(".wrapped-fill"), "over"]),
      page.near(star, [page.line(".wrapped-body", 0, -1), "after"]),
    ],
  },
  variety: {
    exit: "right",
    marks: (page) => [
      page.near(star, [page.line(".wrapped-variety", 0), "after"]),
      page.near(heart, [page.line(".wrapped-variety", 1), "after"]),
      page.near(sparkle, [page.line(".wrapped-variety", 2), "after"]),
    ],
  },
  genre: {
    exit: "right",
    marks: (page) => [
      page.near(
        anarchy,
        [page.line(".wrapped-headline"), "after"],
        [page.line(".wrapped-word", 0, -1), "after"],
      ),
      page.near(bolt, [page.line(".wrapped-body", 0, -1), "after"]),
    ],
  },
  artist: {
    exit: "left",
    marks: (page) => [
      page.near(
        crown,
        [page.line(".wrapped-artist"), "after"],
        [page.line(".wrapped-artist"), "over"],
      ),
      page.near(heart, [page.line(".wrapped-body", 0, -1), "after"]),
    ],
  },
  artists: {
    exit: "right",
    marks: (page) => [
      page.near(star, [page.line(".wrapped-artists-name"), "after"]),
      page.near(sparkle, [page.line(".wrapped-artists-name", 2), "after"]),
    ],
  },
  song: {
    exit: "left",
    marks: (page) => [
      page.near(notes, [page.box(".wrapped-cover"), "after"]),
      page.near(sparkle, [page.line(".wrapped-headline", 0, -1), "after"]),
    ],
  },
  songs: {
    exit: "right",
    marks: (page) => {
      const titles = [1, 2, 3, 4].flatMap((index) => page.line(".wrapped-rank-title", index) ?? []);
      const shortest = titles.sort((a, b) => a.right - b.right)[0];
      return [
        page.near(heart, [page.line(".wrapped-rank-title"), "after"]),
        page.near(spiral, [shortest, "after"]),
      ];
    },
  },
  album: {
    exit: "right",
    marks: (page) => [
      page.near(star, [page.line(".wrapped-kicker"), "overEnd"]),
      page.near(
        bolt,
        [page.line(".wrapped-album-name", 0, -1), "after"],
        [page.line(".wrapped-kicker"), "after"],
      ),
    ],
  },
  months: {
    exit: "left",
    marks: (page) => [
      page.near(flame, [page.box(".wrapped-month.wrapped-peak i"), "overCenter"]),
      page.near(star, [page.line(".wrapped-headline"), "after"]),
    ],
  },
  day: {
    exit: "right",
    marks: (page) => [
      page.near(star, [page.line(".wrapped-day-number"), "after"]),
      page.near(sparkle, [page.line(".wrapped-day-month"), "after"]),
    ],
  },
  streak: {
    exit: "left",
    marks: (page) => [
      page.near(flame, [page.line(".wrapped-streak"), "after"]),
      page.near(sparkle, [page.line(".wrapped-word", 0, -1), "after"]),
    ],
  },
  hour: {
    exit: "right",
    marks: (page, slide) => {
      const bars = [...slide.querySelectorAll(".wrapped-histogram i")];
      const peak = bars.findIndex((bar) => bar.classList.contains("wrapped-peak"));
      return [
        page.near(clock(Math.max(0, peak)), [page.box(".wrapped-histogram"), "overEnd"]),
        page.near(sparkle, [page.line(".wrapped-word", 0, -1), "after"]),
      ];
    },
  },
} satisfies Record<string, Card>;

export type DoodleKind = keyof typeof CARDS;

const doodled = (kind: string): kind is DoodleKind => Object.hasOwn(CARDS, kind);

export function doodlePlan(kinds: readonly string[]) {
  let side: Side = "left";
  return kinds.map((kind) => {
    if (!doodled(kind)) return null;
    const enter = side;
    side = CARDS[kind].exit;
    return { kind, enter };
  });
}

export function drawDoodle(slide: HTMLElement, kind: DoodleKind, enter: Side, seed: number) {
  return settle(slide, () => {
    const page = measure(slide);
    const card: Card = CARDS[kind];
    const marks = card.marks(page, slide).filter((mark) => mark !== null);
    const [line, echo] = [seed, seed + 501].map((each) =>
      route(page, marks, enter, card.exit, each),
    );
    return { height: page.height, paths: [line.body, echo.body, line.exit, echo.exit] };
  });
}
