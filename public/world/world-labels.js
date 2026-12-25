// Keeps 3D world labels readable: room buttons stay clickable and name tags do not pile up.
// Label sizes only change with their text, so each element is measured once per text. A label
// measured while hidden (0×0, e.g. the game started in the Code layout) is measured again.
const labelSizes = new WeakMap();
// Where each label was last drawn: its place in the view (x, y) and how far it was moved from it.
const lastDrawn = new WeakMap();
const lastMove = (label) => {
  const last = lastDrawn.get(label.el);
  return last ? [last.dx, last.dy] : [0, 0];
};
const DOT = 12;
const isDot = (el) => el.classList.contains('is-dot');
function labelBox({ el, x, y }, dx = 0, dy = 0) {
  let size = isDot(el) ? [DOT, DOT, el.textContent] : labelSizes.get(el);
  const text = el.textContent;
  if (!size || !size[0] || !size[1] || size[2] !== text)
    labelSizes.set(el, (size = [el.offsetWidth, el.offsetHeight, text]));
  const [w, h] = size,
    // Matches the CSS anchors: area markers translate(-50%, -50%), device labels (-50%, -100%),
    // characters (-50%, -70%).
    anchor = el.classList.contains('area-marker')
      ? 0.5
      : el.classList.contains('world-device-target')
        ? 1
        : 0.7,
    left = x + dx - w / 2,
    top = y + dy - h * anchor;
  return { left: left - 2, right: left + w + 2, top: top - 2, bottom: top + h + 2, w, h };
}
const overlaps = (a, b) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
// Where a crowded label may move, nearest first: up, then down, then out to either side.
function* offsets(w, h, columns = 2) {
  yield [0, 0];
  for (let k = 1; k <= 12; k++) {
    yield [0, (-k * h) / 2];
    yield [0, (k * h) / 2];
  }
  for (let k = 1; k <= columns; k++)
    for (const side of [-1, 1]) {
      const dx = side * k * (w + 6);
      yield [dx, 0];
      // At a screen edge, moving up alone still leaves a label clipped. Search
      // diagonal positions too, so the parking label can clear the camera toolbar.
      for (let row = 1; row <= 12; row++) {
        yield [dx, (-row * h) / 2];
        yield [dx, (row * h) / 2];
      }
    }
}
const dotReach = (label) => (label.quiet === 'pointed' ? 96 : 36);
// In a view of the whole town a name on everything hides the town. A label marked `quiet` is a dot
// until the technician (`from`) or the pointer is near it, or the keyboard is on it. One marked
// 'pointed' waits for the pointer or the keyboard: a home's rooms are all near the technician.
export function nameNearLabels(labels, { from, pointer, count = 4, reach = 64 } = {}) {
  const away = (point) => (label) => {
      // The pointer finds a label where it is drawn, not where it belongs.
      const [dx, dy] = point === pointer ? lastMove(label) : [0, 0];
      return Math.hypot(label.x + dx - point.x, label.y + dy - point.y);
    },
    nearest = (point) => {
      const distance = away(point);
      return labels.filter((l) => l.quiet && l.visible).sort((a, b) => distance(a) - distance(b));
    };
  const pointed = pointer && nearest(pointer)[0],
    named = new Set(
      from
        ? nearest(from)
            .filter((l) => l.quiet !== 'pointed')
            .slice(0, count)
        : [],
    );
  if (pointed && away(pointer)(pointed) <= reach) {
    named.add(pointed);
    // Named under the pointer, so it must not slide away from the click.
    pointed.pinned = true;
    pointed.priority = 0;
    pointed.spot = lastMove(pointed);
    pointed.maxDisplacement = undefined;
  }
  for (const label of labels) {
    const dot = !!label.quiet && !named.has(label) && !isFocused(label.el);
    label.el.classList.toggle('is-dot', dot);
    // A home's rooms share one small spot in the town, so their dots spread out around it.
    if (dot) label.maxDisplacement = dotReach(label);
  }
}
// The nearest place for a label that is on screen and clear of what is already shown, or null.
function clearSpot(label, { bounds, blocked, shown }) {
  const { w, h } = labelBox(label),
    moves = label.priority > 1 || label.movable || label.nudge,
    spots = moves ? [...offsets(w, h, isDot(label.el) ? 5 : 2)] : [label.spot ?? [0, 0]];
  // While the view is still, a dot stays where it is, so pointing at one does not shuffle the
  // others from under the pointer.
  const last = isDot(label.el) && lastDrawn.get(label.el);
  if (last && Math.hypot(last.x - label.x, last.y - label.y) < 1) spots.unshift(lastMove(label));
  if (label.nudge) spots.push([0, 0]);
  for (const [i, [dx, dy]] of spots.entries()) {
    if (Math.hypot(dx, dy) > (label.nudge ?? label.maxDisplacement ?? Infinity)) continue;
    const mustClear = label.nudge ? i < spots.length - 1 : label.priority > 1,
      box = labelBox(label, dx, dy),
      fits =
        !bounds ||
        (box.left >= bounds.left &&
          box.right <= bounds.right &&
          box.top >= bounds.top &&
          box.bottom <= bounds.bottom);
    if (
      fits &&
      !blocked.some((o) => overlaps(box, o)) &&
      (!mustClear || !shown.some((o) => overlaps(box, o)))
    )
      return { box, dx, dy };
  }
  return null;
}
// Room markers and "You" are placed first and stay put; one with a `nudge` steps up to that many
// pixels off a marker it would cover, and stays put when that is not enough. Resident tags, then device labels, that
// would cover a label already placed move to the nearest clear spot, or hide if there is none.
// Essential labels (buttons with no other keyboard route, such as the community buildings) are
// never hidden: with no clear spot, or off screen, they stay in the tab order but turn transparent
// and click-through, and a focused one is shown, kept inside the bounds, above the other labels.
export function declutterLabels(labels, { bounds, blocked = [] } = {}) {
  const shown = [...blocked];
  for (const label of labels.sort((a, b) => a.priority - b.priority)) {
    let spot = label.visible && clearSpot(label, { bounds, blocked, shown });
    // A name with no room for it is still a dot, so the place can be pointed at and chosen.
    if (!spot && label.visible && label.quiet && !isDot(label.el) && !isFocused(label.el)) {
      label.el.classList.add('is-dot');
      label.maxDisplacement = dotReach(label);
      spot = clearSpot(label, { bounds, blocked, shown });
    }
    let { box, dx, dy } = spot || { box: null, dx: 0, dy: 0 };
    let standby = false;
    if (!box && label.essential) {
      const focused = isFocused(label.el) || label.pinned;
      standby = !focused;
      [dx, dy] = focused ? focusOffset(label, bounds) : [0, 0];
      if (focused) box = labelBox(label, dx, dy);
    }
    if (box) shown.push(box);
    if (box) lastDrawn.set(label.el, { x: label.x, y: label.y, dx, dy });
    else lastDrawn.delete(label.el);
    const style = label.el.style,
      visibility = box || standby ? 'visible' : 'hidden';
    if (style.visibility !== visibility) style.visibility = visibility;
    if (label.essential) {
      const opacity = standby ? '0' : '',
        pointerEvents = standby ? 'none' : '',
        zIndex = box && !standby && (isFocused(label.el) || label.pinned) ? '6' : '';
      if ((style.opacity || '') !== opacity) style.opacity = opacity;
      if ((style.pointerEvents || '') !== pointerEvents) style.pointerEvents = pointerEvents;
      if ((style.zIndex || '') !== zIndex) style.zIndex = zIndex;
    }
    if (box && (dx || dy)) {
      style.left = label.x + dx + 'px';
      style.top = label.y + dy + 'px';
    }
  }
}
const isFocused = (el) => !!el.ownerDocument && el.ownerDocument.activeElement === el;
// The shift that brings a focused essential label fully inside the bounds (it may be off screen).
function focusOffset(label, bounds) {
  if (!bounds) return [0, 0];
  const b = labelBox(label),
    shift = (low, high, min, max) => (low < min ? min - low : high > max ? max - high : 0);
  return [
    shift(b.left, b.right, bounds.left, bounds.right),
    shift(b.top, b.bottom, bounds.top, bounds.bottom),
  ];
}
