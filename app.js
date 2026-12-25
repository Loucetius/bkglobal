"use strict";

// One page, five designs. The data (data.js) and all behaviour are shared; a design is only
// a value of <body data-theme>, and app.css lays the same elements out differently for each.
const data = window.BKG_RANKING ?? {players: [], servers: [], countries: {}, updated: "", next: ""};
const pageSize = 100;
const maxSuggestions = 8;
const format = new Intl.NumberFormat("en-US");
const roman = ["", "I", "II", "III"];
const $ = selector => document.querySelector(selector);
const rows = $("#rows");
const pager = $("#pager");
const search = $("#searchUser");
const suggest = $("#suggest");
const status = $("#status");
const sorts = Array.from(document.querySelectorAll("[data-sort]"));
const themes = Array.from(document.querySelectorAll(".switch button"));

let players = [];
let sortBy = "loot";
let page = 0;
let found = null;
let active = -1;
let shown = [];
let theme = document.body.dataset.theme;
let lootTop = 1;  // highest loot of all, the full width of a loot bar

function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) {
        node.className = className;
    }
    if (text !== undefined) {
        node.textContent = text;
    }
    return node;
}

function flag(player) {
    const image = element("img", "c-flag");
    image.src = `img/flags/${player.lang}.svg`;
    image.alt = data.countries[player.lang] ?? player.lang.toUpperCase();
    image.width = 22;
    image.height = 15;
    image.loading = "lazy";
    return image;
}

function nameCell(player, tag = "span") {
    const cell = element(tag, "c-name");
    cell.append(element("b", "", player.name));
    if (player.order) {
        cell.append(" ", element("i", "", player.order));
    }
    return cell;
}

function number(className, value, label) {
    const cell = element("span", className, format.format(value));
    cell.dataset.label = label;
    return cell;
}

function renderRow(player, rank, top) {
    const row = element("li", "row");
    row.player = player;  // hover.js reads this for its cards
    row.classList.toggle("is-found", player === found);
    const place = element("span", "c-rank", String(rank));
    if (rank <= 3) {
        place.dataset.roman = roman[rank];
        row.dataset.top = String(rank);
    }
    const loot = element("span", "c-loot");
    loot.dataset.label = "Loot";
    loot.append(element("em", "", format.format(player.loot)), element("u", "bar"));
    loot.style.setProperty("--share", (player.loot / top).toFixed(4));
    const ratio = element("span", "c-ratio");
    const fought = player.win + player.lose;
    const share = fought ? player.win / fought : 0;
    ratio.style.setProperty("--win", share.toFixed(4));
    ratio.title = `${Math.round(share * 100)}% of decided fights won`;
    ratio.append(element("u"), element("small", "", `${Math.round(share * 100)}%`));
    row.append(place, flag(player), element("span", "c-server", player.server), nameCell(player),
        number("c-level", player.level, "Level"), loot, number("c-fights", player.fights, "Fights"),
        number("c-win", player.win, "Wins"), number("c-lose", player.lose, "Losses"), ratio);
    return row;
}

function renderPodium() {
    const podium = $("#podium");
    podium.replaceChildren(...players.slice(0, 3).map((player, index) => {
        const item = element("li", "pod");
        item.dataset.place = String(index + 1);
        const head = element("div", "pod-head");
        head.append(flag(player), element("span", "c-server", player.server));
        const stats = element("p", "pod-stats");
        stats.append(element("span", "", `Level ${player.level}`), element("span", "", `${format.format(player.win)} wins`));
        item.append(element("span", "pod-place", roman[index + 1]), head, nameCell(player, "p"),
            element("em", "pod-loot", format.format(player.loot)), stats);
        return item;
    }));
}

// The arena design shows the first three on a podium, so its first page starts the list at 4.
function render() {
    const start = page * pageSize;
    const skip = theme === "arena" && page === 0 ? 3 : 0;
    rows.replaceChildren(...players.slice(start + skip, start + pageSize)
        .map((player, index) => renderRow(player, start + skip + index + 1, lootTop)));
    pager.value = String(page);
    $("#prev").disabled = page === 0;
    $("#next").disabled = page >= pager.options.length - 1;
    document.body.classList.toggle("first-page", page === 0);
}

function update() {
    players = data.players.slice();
    players.sort((a, b) => b[sortBy] - a[sortBy] || b.loot - a.loot || a.name.localeCompare(b.name));
    lootTop = Math.max(1, ...data.players.map(player => player.loot));
    pager.replaceChildren();
    for (let start = 0; start < players.length; start += pageSize) {
        pager.add(new Option(`${start + 1}–${Math.min(start + pageSize, players.length)}`, String(start / pageSize)));
    }
    sorts.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.sort === sortBy)));
    page = found ? Math.floor(players.indexOf(found) / pageSize) : 0;
    renderPodium();
    render();
}

function go(target) {
    page = Math.max(0, Math.min(pager.options.length - 1, target));
    status.textContent = "";
    render();
}

pager.addEventListener("change", () => go(Number(pager.value)));
$("#prev").addEventListener("click", () => go(page - 1));
$("#next").addEventListener("click", () => go(page + 1));
sorts.forEach(button => button.addEventListener("click", () => {
    sortBy = button.dataset.sort;
    update();
}));

// Search: names that start with the text first, then word starts, then anywhere in the name.
function matches(query) {
    const text = query.trim().toLocaleLowerCase();
    if (!text) {
        return [];
    }
    const graded = [];
    players.forEach((player, index) => {
        const name = `${player.name} ${player.order}`.toLocaleLowerCase();
        const at = name.indexOf(text);
        if (at >= 0) {
            graded.push({player, rank: index + 1, grade: at === 0 ? 0 : name[at - 1] === " " ? 1 : 2});
        }
    });
    return graded.sort((a, b) => a.grade - b.grade || a.rank - b.rank);
}

function closeSuggestions() {
    suggest.hidden = true;
    suggest.replaceChildren();
    search.setAttribute("aria-expanded", "false");
    active = -1;
    shown = [];
}

function markActive() {
    Array.from(suggest.children).forEach((item, index) => {
        item.setAttribute("aria-selected", String(index === active));
    });
}

function showSuggestions() {
    const all = matches(search.value);
    shown = all.slice(0, maxSuggestions);
    active = -1;
    if (!search.value.trim()) {
        closeSuggestions();
        return;
    }
    const items = shown.map(({player, rank}) => {
        const item = element("li");
        item.setAttribute("role", "option");
        item.append(element("span", "s-rank", `#${rank}`), flag(player), element("span", "c-server", player.server),
            nameCell(player));
        item.addEventListener("mousedown", event => {
            event.preventDefault();
            choose(player);
        });
        return item;
    });
    if (!items.length) {
        items.push(element("li", "s-note", "No knight with this name"));
    } else if (all.length > shown.length) {
        items.push(element("li", "s-note", `+${all.length - shown.length} more · keep typing`));
    }
    suggest.replaceChildren(...items);
    suggest.hidden = false;
    search.setAttribute("aria-expanded", "true");
}

function choose(player) {
    found = player;
    search.value = player.name;
    closeSuggestions();
    const rank = players.indexOf(player) + 1;
    page = Math.floor((rank - 1) / pageSize);
    status.textContent = `${player.name} is ranked #${rank}`;
    render();
    (rows.querySelector(".is-found") ?? $("#podium")).scrollIntoView({block: "center", behavior: "smooth"});
}

search.addEventListener("input", () => {
    if (!search.value.trim() && (found || status.textContent)) {
        found = null;
        status.textContent = "";
        render();
    }
    showSuggestions();
});
search.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeSuggestions();
    } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && shown.length) {
        event.preventDefault();
        active = (active + (event.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length;
        markActive();
    }
});
search.addEventListener("blur", closeSuggestions);
$("#searchBox").addEventListener("submit", event => {
    event.preventDefault();
    const pick = shown[active] ?? matches(search.value)[0];
    if (pick) {
        choose(pick.player);
    } else {
        found = null;
        status.textContent = search.value.trim() ? "No player found with this name." : "";
        render();
    }
});

// Countdown to the next daily update. --left (1 → 0 over a day) drives the ring and the ember line.
function startCountdown() {
    const first = Date.parse(data.next ?? "");
    if (Number.isNaN(first)) {
        return;
    }
    const day = 86400000;
    const pad = value => String(value).padStart(2, "0");
    const tick = () => {
        const now = Date.now();
        const target = first > now ? first : first + Math.ceil((now - first + 1) / day) * day;
        const left = Math.floor((target - now) / 1000);
        $("#cd-h").textContent = pad(Math.floor(left / 3600));
        $("#cd-m").textContent = pad(Math.floor(left / 60) % 60);
        $("#cd-s").textContent = pad(left % 60);
        document.documentElement.style.setProperty("--left", Math.min(1, (target - now) / day).toFixed(4));
    };
    tick();
    setInterval(tick, 1000);
}

function setTheme(name) {
    theme = name;
    document.body.dataset.theme = name;
    themes.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.theme === name)));
    history.replaceState(null, "", `#${name}`);
    render();
    window.scrollTo(0, 0);
}

themes.forEach(button => button.addEventListener("click", () => setTheme(button.dataset.theme)));

$("#updated").textContent = data.updated ? `last update ${data.updated}` : "";
update();
startCountdown();
const wanted = location.hash.slice(1);
if (themes.some(button => button.dataset.theme === wanted)) {
    setTheme(wanted);
}
