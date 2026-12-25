// Small parchment cards on hover: the flag tells about the server, the name tells a little about the knight.
(() => {
    "use strict";
    const data = window.BKG_RANKING ?? {players: [], countries: {}};
    const rows = document.querySelector("#rows");
    const format = new Intl.NumberFormat("en-US");
    const byLoot = data.players.slice().sort((a, b) => b.loot - a.loot);
    const globalRank = new Map(byLoot.map((player, index) => [player, index + 1]));
    const serverRank = new Map();
    const servers = new Map();  // server -> {count, best, loot}
    for (const player of byLoot) {
        const info = servers.get(player.server) ?? {count: 0, best: player, loot: 0};
        info.count += 1;
        info.loot += player.loot;
        servers.set(player.server, info);
        serverRank.set(player, info.count);
    }
    // an order (clan) belongs to one server, so the same tag on two servers is two orders
    const orders = new Map();  // "server|tag" -> {count, best}
    const orderKey = player => `${player.server}|${player.order}`;
    for (const player of byLoot) {
        if (!player.order) continue;
        const info = orders.get(orderKey(player)) ?? {count: 0, best: player};
        info.count += 1;
        orders.set(orderKey(player), info);
    }

    const make = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const tip = make("div", "tip");
    tip.setAttribute("role", "tooltip");
    tip.hidden = true;
    document.body.append(tip);

    const lines = pairs => {
        const list = make("dl");
        for (const [label, value] of pairs) {
            list.append(make("dt", "", label), make("dd", "", value));
        }
        return list;
    };

    function serverCard(player) {
        const info = servers.get(player.server);
        const title = make("p", "tip-title");
        const image = make("img");
        image.src = `img/flags/${player.lang}.svg`;
        image.alt = "";
        title.append(image, data.countries[player.lang] ?? player.lang.toUpperCase());
        return [title, lines([
            ["Server", player.server],
            ["Top knight", info.best.name],
        ])];
    }

    function orderCard(player) {
        const info = orders.get(orderKey(player));
        const title = make("p", "tip-title");
        title.append(player.order, make("small", "", player.server));
        return [title, lines([
            ["Knights in the hall", format.format(info.count)],
            ["Strongest", info.best.name],
        ])];
    }

    function knightCard(player) {
        const title = make("p", "tip-title");
        title.append(player.name);
        if (player.order) title.append(make("small", "", player.order));
        return [title, lines([
            ["Global rank", `#${globalRank.get(player)}`],
            [`Rank on ${player.server}`, `#${serverRank.get(player)}`],
        ])];
    }

    let shownFor = null;
    function show(target, parts) {
        if (shownFor === target) return;
        shownFor = target;
        tip.replaceChildren(...parts);
        tip.hidden = false;
        const box = target.getBoundingClientRect();
        const size = tip.getBoundingClientRect();
        const x = Math.max(8, Math.min(box.left, window.innerWidth - size.width - 8));
        const below = box.bottom + 8;
        const y = below + size.height > window.innerHeight - 8 ? box.top - size.height - 8 : below;
        tip.style.setProperty("--x", `${Math.round(x)}px`);
        tip.style.setProperty("--y", `${Math.round(y)}px`);
    }
    function hide() {
        shownFor = null;
        tip.hidden = true;
    }

    rows.addEventListener("mouseover", event => {
        const row = event.target.closest(".row");
        const player = row?.player;
        if (!player) return hide();
        const flag = event.target.closest("img.c-flag");
        const name = event.target.closest(".c-name b");
        const order = event.target.closest(".c-name i");
        if (flag) show(flag, serverCard(player));
        else if (name) show(name, knightCard(player));
        else if (order) show(order, orderCard(player));
        else hide();
    });
    rows.addEventListener("mouseleave", hide);
    window.addEventListener("scroll", hide, {passive: true});

    // The next update is shown as a date only; the potion beside it still drains through the day.
    const first = new Date(data.next ?? "").getTime();
    const label = document.querySelector("#next-date");
    if (label && Number.isFinite(first)) {
        const day = 24 * 60 * 60 * 1000;
        const now = Date.now();
        const target = first > now ? first : first + Math.ceil((now - first + 1) / day) * day;
        label.textContent = new Date(target).toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"});
        // one soft line under the table: when it was last updated and when it will be next
        const updated = document.querySelector("#updated");
        if (updated && data.updated) {
            // the dot in the middle is a quiet door: a link to the old, game-like look (classic/)
            const classic = document.createElement("a");
            classic.href = "classic/";
            classic.target = "_blank";
            classic.rel = "noopener";
            classic.textContent = "\u00b7";
            classic.setAttribute("aria-label", "classic view");
            updated.replaceChildren(`Updated ${data.updated} `, classic, ` next on ${label.textContent}`);
        }
    }
})();
