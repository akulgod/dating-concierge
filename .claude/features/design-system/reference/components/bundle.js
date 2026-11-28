/* @ds-bundle: {"format":4,"namespace":"SwipeItOut","components":[{"name":"Button"},{"name":"ActionButton"},{"name":"Chip"},{"name":"ActivityCard"},{"name":"SwipeDeck"},{"name":"ResultRow"},{"name":"LinkBox"},{"name":"ScreenHeader"},{"name":"PickTile"},{"name":"TextField"},{"name":"BottomNav"}]} */
(function () {
  "use strict";
  var R = function () { return window.React; };
  var h = function () { var r = R(); return r.createElement.apply(r, arguments); };
  var cx = function () { return Array.prototype.filter.call(arguments, Boolean).join(" "); };
  var omit = function (obj, keys) {
    var out = {};
    for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k) && keys.indexOf(k) < 0) out[k] = obj[k];
    return out;
  };

  var CATEGORY_LABELS = {
    "food-drink": "Food & drink",
    entertainment: "Entertainment",
    active: "Active",
    outdoors: "Outdoors",
    culture: "Culture",
    chill: "Chill"
  };
  var artClass = function (category) { return cx("sio-art", CATEGORY_LABELS[category] ? "sio-art-" + category : null); };

  // Swipe constants: keep in sync with src/app/s/[code]/views/swipe-deck.tsx.
  var THRESHOLD_PX = 100;
  var FLICK_PX_PER_MS = 0.5;
  var FLICK_MIN_PX = 30;
  var FLY_MS = 220;
  var FLY_OFF_PX = 600;

  function reducedMotion() {
    return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function Button(props) {
    var variant = props.variant || "primary";
    var pending = !!props.pending;
    var rest = omit(props, ["variant", "pending", "pendingLabel", "children", "className", "href"]);
    var label = pending ? (props.pendingLabel || props.children) : props.children;
    var className = cx("sio-btn", "sio-btn-" + variant);
    if (props.href) {
      return h("a", Object.assign({}, rest, { href: props.href, className: className, "aria-disabled": pending || undefined }), label);
    }
    return h("button", Object.assign({ type: "button" }, rest, { className: className, disabled: pending || props.disabled }), label);
  }

  function ActionButton(props) {
    var kind = props.kind === "like" ? "like" : "pass";
    var rest = omit(props, ["kind", "className", "children"]);
    return h(
      "button",
      Object.assign({ type: "button", "aria-label": kind === "like" ? "Like" : "Pass" }, rest, { className: cx("sio-action", "sio-action-" + kind) }),
      h("span", { "aria-hidden": true }, kind === "like" ? "♥" : "✕")
    );
  }

  function Chip(props) {
    var text = props.children != null ? props.children : CATEGORY_LABELS[props.category] || props.category;
    return h("span", { className: "sio-chip" }, text);
  }

  function ActivityCard(props) {
    return h(
      "div",
      { className: "sio-card" },
      h("div", { className: cx("sio-card-art", artClass(props.category)) }, h("span", { "aria-hidden": true }, props.emoji)),
      h(
        "div",
        { className: "sio-card-body" },
        h("h2", { className: "sio-card-title" }, props.title),
        props.category ? h(Chip, { category: props.category }) : null,
        props.blurb ? h("p", { className: "sio-card-blurb" }, props.blurb) : null
      )
    );
  }

  function SwipeDeck(props) {
    var React = R();
    var cards = props.cards || [];
    var total = props.total != null ? props.total : cards.length;
    var startIndex = props.startIndex || 0;
    var keyboard = props.keyboard !== false;

    var s1 = React.useState(0), index = s1[0], setIndex = s1[1];
    var s2 = React.useState(0), dx = s2[0], setDx = s2[1];
    var s3 = React.useState(false), dragging = s3[0], setDragging = s3[1];
    var s4 = React.useState(null), flying = s4[0], setFlying = s4[1];

    // Refs, not state, guard commit(): two taps or key presses can land before a re-render.
    var indexRef = React.useRef(0);
    var busy = React.useRef(false);
    var drag = React.useRef(null);
    var timer = React.useRef(undefined);
    var latest = React.useRef(props);
    latest.current = props;

    React.useEffect(function () {
      return function () { clearTimeout(timer.current); };
    }, []);

    var commit = React.useCallback(function (liked) {
      var card = cards[indexRef.current];
      if (!card || busy.current) return;
      busy.current = true;
      indexRef.current += 1;
      if (latest.current.onSwipe) latest.current.onSwipe(card, liked);
      var advance = function () {
        setIndex(indexRef.current);
        setFlying(null);
        setDx(0);
        busy.current = false;
        if (indexRef.current >= cards.length && latest.current.onFinish) latest.current.onFinish();
      };
      if (reducedMotion()) {
        advance();
      } else {
        setFlying(liked ? "right" : "left");
        timer.current = setTimeout(advance, FLY_MS);
      }
    }, [cards]);

    React.useEffect(function () {
      if (!keyboard) return undefined;
      function onKey(e) {
        if (e.key === "ArrowRight") commit(true);
        else if (e.key === "ArrowLeft") commit(false);
      }
      window.addEventListener("keydown", onKey);
      return function () { window.removeEventListener("keydown", onKey); };
    }, [commit, keyboard]);

    function onPointerDown(e) {
      if (busy.current) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { startX: e.clientX, startT: e.timeStamp };
      setDragging(true);
    }
    function onPointerMove(e) {
      if (!drag.current) return;
      setDx(e.clientX - drag.current.startX);
    }
    function onPointerUp(e) {
      var start = drag.current;
      drag.current = null;
      setDragging(false);
      if (!start) return;
      var delta = e.clientX - start.startX;
      var velocity = delta / Math.max(e.timeStamp - start.startT, 1);
      var flick = Math.abs(velocity) > FLICK_PX_PER_MS && Math.abs(delta) > FLICK_MIN_PX;
      if (Math.abs(delta) > THRESHOLD_PX || flick) commit(delta > 0);
      else setDx(0);
    }

    var card = cards[index];
    var next = cards[index + 1];
    var offset = flying === "right" ? FLY_OFF_PX : flying === "left" ? -FLY_OFF_PX : dx;
    var strength = Math.min(Math.abs(dx) / THRESHOLD_PX, 1);
    var stackStyle = props.height != null ? { height: props.height } : undefined;

    var stack = card
      ? [
          next ? h("div", { key: "next-" + next.id, "aria-hidden": true, className: "sio-deck-next" }, h(ActivityCard, next)) : null,
          h(
            "div",
            {
              key: "top-" + card.id,
              className: "sio-deck-top",
              onPointerDown: onPointerDown,
              onPointerMove: onPointerMove,
              onPointerUp: onPointerUp,
              onPointerCancel: onPointerUp,
              style: {
                transform: "translateX(" + offset + "px) rotate(" + offset / 20 + "deg)",
                transition: dragging ? "none" : "transform " + FLY_MS + "ms ease-out"
              }
            },
            h(ActivityCard, card),
            h("span", { "aria-hidden": true, className: "sio-stamp sio-stamp-yes", style: { opacity: dx > 0 ? strength : 0 } }, "Yes"),
            h("span", { "aria-hidden": true, className: "sio-stamp sio-stamp-nope", style: { opacity: dx < 0 ? strength : 0 } }, "Nope")
          )
        ]
      : h("p", { role: "status", className: "sio-deck-empty" }, props.doneLabel || "All done!");

    return h(
      "div",
      { className: "sio-deck" },
      h("p", { className: "sio-deck-count" }, Math.min(startIndex + index + 1, total) + " of " + total),
      h("div", { className: "sio-deck-stack", style: stackStyle }, stack),
      h(
        "div",
        { className: "sio-deck-actions" },
        h(ActionButton, { kind: "pass", onClick: function () { commit(false); }, disabled: !card }),
        h(ActionButton, { kind: "like", onClick: function () { commit(true); }, disabled: !card })
      )
    );
  }

  function ResultRow(props) {
    return h(
      props.as || "li",
      { className: "sio-row" },
      h("span", { "aria-hidden": true, className: cx("sio-row-art", artClass(props.category)) }, props.emoji),
      h(
        "div",
        { className: "sio-row-text" },
        h("p", { className: "sio-row-title" }, props.title),
        props.blurb ? h("p", { className: "sio-row-blurb" }, props.blurb) : null
      )
    );
  }

  function LinkBox(props) {
    var React = R();
    var s = React.useState("idle"), status = s[0], setStatus = s[1];
    var timer = React.useRef(undefined);
    React.useEffect(function () { return function () { clearTimeout(timer.current); }; }, []);
    var canShare = typeof navigator !== "undefined" && typeof navigator.share === "function" && props.share !== false;

    function copy() {
      if (!props.url) return;
      clearTimeout(timer.current);
      var done = function () {
        setStatus("copied");
        timer.current = setTimeout(function () { setStatus("idle"); }, 2000);
      };
      try {
        navigator.clipboard.writeText(props.url).then(done, function () { setStatus("failed"); });
      } catch (err) {
        setStatus("failed");
      }
    }
    function share() {
      navigator.share({ title: "Swipe it out", text: props.shareText || "Help me decide what we should do", url: props.url }).catch(function () {});
    }

    return h(
      "div",
      { className: "sio-link" },
      h("p", { className: "sio-link-url" }, props.url || " "),
      h(Button, { variant: "secondary", onClick: copy, disabled: !props.url }, status === "copied" ? "Copied!" : "Copy link"),
      status === "failed" ? h("p", { role: "status", className: "sio-link-note" }, "Couldn’t copy; select the link instead.") : null,
      canShare ? h(Button, { variant: "secondary", onClick: share }, "Share") : null
    );
  }

  function ScreenHeader(props) {
    var Tag = props.level === 2 ? "h2" : "h1";
    return h(
      "div",
      { className: cx("sio-header", props.size === "hero" ? "sio-header-hero" : null) },
      props.emoji ? h("div", { "aria-hidden": true, className: "sio-header-emoji" }, props.emoji) : null,
      h(Tag, { className: "sio-header-title" }, props.title),
      props.subtitle ? h("p", { className: "sio-header-sub" }, props.subtitle) : null
    );
  }

  function PickTile(props) {
    var selected = !!props.selected;
    var rest = omit(props, ["emoji", "label", "selected", "onToggle", "className", "children", "onClick"]);
    return h(
      "button",
      Object.assign({ type: "button" }, rest, {
        "aria-pressed": selected,
        className: cx("sio-pick", selected ? "sio-pick-on" : null),
        onClick: props.onToggle
      }),
      h("span", { "aria-hidden": true, className: "sio-pick-emoji" }, props.emoji),
      h("span", { className: "sio-pick-label" }, props.label),
      selected ? h("span", { "aria-hidden": true, className: "sio-pick-check" }, "✓") : null
    );
  }

  function TextField(props) {
    var id = props.id;
    var helpId = props.help ? id + "-help" : undefined;
    var rest = omit(props, ["label", "help", "multiline", "className", "id"]);
    var control = h(
      props.multiline === false ? "input" : "textarea",
      Object.assign({}, rest, { id: id, className: "sio-field-control", "aria-describedby": helpId })
    );
    return h(
      "div",
      { className: "sio-field" },
      h("label", { htmlFor: id, className: "sio-field-label" }, props.label),
      control,
      props.help ? h("p", { id: helpId, className: "sio-field-help" }, props.help) : null
    );
  }

  // BottomNav icons: 24 x 24 line drawings in currentColor, so they take the label's colour.
  // On the current tab, shapes marked "sio-nav-fill" fill in and the die's pips cut out of it.
  var NAV_ICONS = {
    plans: [
      ["rect", { className: "sio-nav-fill", x: 4, y: 4, width: 16, height: 16, rx: 4 }],
      ["circle", { className: "sio-nav-pip", cx: 9, cy: 9, r: 1.5, stroke: "none" }],
      ["circle", { className: "sio-nav-pip", cx: 12, cy: 12, r: 1.5, stroke: "none" }],
      ["circle", { className: "sio-nav-pip", cx: 15, cy: 15, r: 1.5, stroke: "none" }]
    ],
    interests: [
      ["path", { className: "sio-nav-fill", d: "M12 3c.6 4.9 4.1 8.4 9 9-4.9.6-8.4 4.1-9 9-.6-4.9-4.1-8.4-9-9 4.9-.6 8.4-4.1 9-9z" }]
    ],
    account: [
      ["circle", { className: "sio-nav-fill", cx: 12, cy: 8, r: 4 }],
      ["path", { className: "sio-nav-fill", d: "M4.5 20.5c.6-3.9 3.6-6.5 7.5-6.5s6.9 2.6 7.5 6.5z" }]
    ],
    // Two people: a head and shoulders in front, a smaller one behind it, raised, kept apart by a clear gap.
    friends: [
      ["circle", { className: "sio-nav-fill", cx: 8.5, cy: 8.5, r: 3.5 }],
      ["path", { className: "sio-nav-fill", d: "M2 20.5c.5-3.4 3-5.5 6.5-5.5s6 2.1 6.5 5.5z" }],
      ["circle", { className: "sio-nav-fill", cx: 17.5, cy: 7.5, r: 2.5 }],
      ["path", { className: "sio-nav-fill", d: "M16 13.2c.5-.1 1-.2 1.5-.2 2.5 0 4.2 1.9 4.5 5h-3.6c-.4-1.9-1.2-3.5-2.4-4.8z" }]
    ]
  };

  function NavIcon(props) {
    var parts = NAV_ICONS[props.name] || [];
    return h.apply(null, [
      "svg",
      {
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": true,
        focusable: "false"
      }
    ].concat(parts.map(function (p, i) { return h(p[0], Object.assign({ key: i }, p[1])); })));
  }

  function BottomNav(props) {
    var items = props.items || [];
    return h(
      "nav",
      { className: "sio-nav", "aria-label": props.label },
      h(
        "ul",
        { className: "sio-nav-list" },
        items.map(function (item) {
          var here = item.href === props.current;
          return h(
            "li",
            { key: item.href },
            h(
              "a",
              { href: item.href, className: "sio-nav-tab", "aria-current": here ? "page" : undefined },
              h("span", { className: "sio-nav-icon" }, h(NavIcon, { name: item.icon })),
              h("span", { className: "sio-nav-label" }, item.label)
            )
          );
        })
      )
    );
  }

  var api = {
    Button: Button,
    ActionButton: ActionButton,
    Chip: Chip,
    ActivityCard: ActivityCard,
    SwipeDeck: SwipeDeck,
    ResultRow: ResultRow,
    LinkBox: LinkBox,
    ScreenHeader: ScreenHeader,
    PickTile: PickTile,
    TextField: TextField,
    BottomNav: BottomNav
  };
  window.SwipeItOut = Object.assign(window.SwipeItOut || {}, api);
})();
