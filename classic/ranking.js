"use strict";

// Static page: all data comes from data.js (window.BKG_RANKING), written by bkg/yayin_oyun.py.
const pageSize = 100;
const metrics = ["level", "loot", "fights", "win", "lose"];
const format = new Intl.NumberFormat("en-US");
const offset = document.querySelector("#highscoreOffset");
const search = document.querySelector("#searchUser");
const suggest = document.querySelector("#search-suggest");
const maxSuggestions = 8;
const status = document.querySelector("#ranking-status");
const rows = document.querySelector("#rank-rows");
const sorts = Array.from(document.querySelectorAll("[data-sort]"));
const data = window.BKG_RANKING ?? {players: [], servers: [], countries: {}, updated: ""};
let players = [];
let sortBy = "loot";
let page = 0;
let found = null;
let suggestions = [];
let activeSuggestion = -1;

function normalize(name) {
    return name.trim().toLocaleLowerCase("en-US");
}

function label(player) {
    return [player.name, player.order].filter(Boolean).join(" ");
}

function flagImage(player) {
    const country = data.countries[player.lang] ?? player.lang.toUpperCase();
    const flag = document.createElement("img");
    flag.className = "flag";
    flag.src = `img/flags/${player.lang}.svg`;
    flag.alt = country;
    flag.title = country;
    flag.width = 18;
    flag.height = 12;
    return flag;
}

function renderPlayer(player, rank) {
    const row = document.createElement("tr");
    const cells = Array.from({length: 8}, (_, index) => {
        const cell = row.insertCell();
        cell.className = `highscore0${index + 1}`;
        return cell;
    });
    cells[0].textContent = format.format(rank);

    // The game shows the karma icon in this column; here it carries the country flag instead.
    const flag = flagImage(player);
    cells[1].append(flag);

    cells[2].classList.add("playerName");
    const wrap = document.createElement("div");
    wrap.className = "name-wrap";
    const server = document.createElement("span");
    server.className = "server-tag";
    server.textContent = player.server;
    server.title = `${flag.title} · server ${player.server.split(" ")[1]}`;
    const name = document.createElement("a");
    name.className = "name-text";
    name.textContent = label(player);
    name.title = name.textContent;
    wrap.append(server, name);
    cells[2].append(wrap);

    metrics.forEach((metric, index) => {
        cells[index + 3].textContent = format.format(player[metric]);
    });
    row.classList.toggle("is-found", player === found);
    return row;
}

// Very long titles: step the font down a little instead of cutting the name off.
function fitNames(body) {
    const names = Array.from(body.querySelectorAll(".name-text"));
    ["is-tight", "is-tighter"].forEach(step => {
        names.filter(name => name.scrollWidth > name.clientWidth).forEach(name => name.classList.add(step));
    });
}

function render() {
    const start = page * pageSize;
    offset.value = String(page);
    rows.replaceChildren(...players.slice(start, start + pageSize)
        .map((player, index) => renderPlayer(player, start + index + 1)));
    fitNames(rows);
}

// Rebuilds the list for the chosen sort column, then the "1-100, 101-200…" page list.
function update() {
    players = data.players.slice();
    players.sort((a, b) => b[sortBy] - a[sortBy] || b.loot - a.loot || a.name.localeCompare(b.name));
    offset.replaceChildren();
    for (let start = 0; start < players.length; start += pageSize) {
        const end = Math.min(start + pageSize, players.length);
        offset.add(new Option(`${start + 1}-${end}`, String(start / pageSize)));
    }
    sorts.forEach(button => {
        const heading = button.closest("th");
        heading.removeAttribute("aria-sort");
        if (button.dataset.sort === sortBy) {
            heading.setAttribute("aria-sort", "descending");
        }
    });
    page = found ? Math.floor(players.indexOf(found) / pageSize) : 0;
    render();
}

offset.addEventListener("change", () => {
    page = Number(offset.value);
    status.textContent = "";
    render();
});


sorts.forEach(button => button.addEventListener("click", () => {
    sortBy = button.dataset.sort;
    found = null;
    status.textContent = "";
    update();
}));

// Players of the current list that match the typed text: names starting with it first,
// then a word starting with it (titles, order tag), then any other match.
function matches(query) {
    const grade = player => {
        const text = normalize(label(player));
        if (text.startsWith(query)) {
            return 0;
        }
        return text.split(/[\s\[\]]+/).some(word => word.startsWith(query)) ? 1 : text.includes(query) ? 2 : 3;
    };
    return players.map((player, index) => ({player, rank: index + 1, grade: grade(player)}))
        .filter(entry => entry.grade < 3)
        .sort((a, b) => a.grade - b.grade || a.rank - b.rank);
}

function closeSuggestions() {
    suggestions = [];
    activeSuggestion = -1;
    suggest.hidden = true;
    suggest.replaceChildren();
    search.setAttribute("aria-expanded", "false");
    search.removeAttribute("aria-activedescendant");
}

function markActive(index) {
    activeSuggestion = index;
    Array.from(suggest.children).forEach((item, position) => {
        item.setAttribute("aria-selected", String(position === index));
    });
    if (index >= 0) {
        search.setAttribute("aria-activedescendant", `suggestion-${index}`);
        suggest.children[index].scrollIntoView({block: "nearest"});
    } else {
        search.removeAttribute("aria-activedescendant");
    }
}

function showSuggestions() {
    const query = normalize(search.value);
    if (!query) {
        closeSuggestions();
        return;
    }
    const all = matches(query);
    suggestions = all.slice(0, maxSuggestions);
    activeSuggestion = -1;
    const items = suggestions.map((entry, index) => {
        const item = document.createElement("li");
        item.id = `suggestion-${index}`;
        item.setAttribute("role", "option");
        item.setAttribute("aria-selected", "false");
        const rank = document.createElement("span");
        rank.className = "suggest-rank";
        rank.textContent = `#${format.format(entry.rank)}`;
        const name = document.createElement("span");
        name.className = "suggest-name";
        name.textContent = label(entry.player);
        name.title = name.textContent;
        const server = document.createElement("span");
        server.className = "suggest-server";
        server.textContent = entry.player.server;
        item.append(rank, flagImage(entry.player), server, name);
        // mousedown, not click: the choice must land before the input loses focus
        item.addEventListener("mousedown", event => {
            event.preventDefault();
            choose(entry.player);
        });
        item.addEventListener("mousemove", () => markActive(index));
        return item;
    });
    if (!items.length) {
        const empty = document.createElement("li");
        empty.className = "suggest-empty";
        empty.textContent = "No knight with this name";
        items.push(empty);
    } else if (all.length > suggestions.length) {
        const more = document.createElement("li");
        more.className = "suggest-empty";
        more.textContent = `+${format.format(all.length - suggestions.length)} more · keep typing`;
        items.push(more);
    }
    suggest.replaceChildren(...items);
    suggest.hidden = false;
    search.setAttribute("aria-expanded", "true");
    search.removeAttribute("aria-activedescendant");
}

// Jumps to the page of the chosen knight and frames the row.
function choose(player) {
    found = player;
    search.value = player.name;
    status.textContent = "";
    closeSuggestions();
    page = Math.floor(players.indexOf(found) / pageSize);
    render();
    rows.querySelector(".is-found")?.scrollIntoView({block: "center"});
}

search.addEventListener("input", () => {
    // Emptying the box also takes the frame off the row that was found.
    if (!search.value.trim() && (found || status.textContent)) {
        found = null;
        status.textContent = "";
        render();
    }
    showSuggestions();
});
search.addEventListener("focus", showSuggestions);
search.addEventListener("blur", closeSuggestions);
search.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeSuggestions();
    } else if (suggestions.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        const next = activeSuggestion + step;
        markActive(next < -1 ? suggestions.length - 1 : next >= suggestions.length ? -1 : next);
    }
});

document.querySelector("#searchBox").addEventListener("submit", event => {
    event.preventDefault();
    const query = normalize(search.value);
    const picked = suggestions[activeSuggestion]?.player ?? (query ? matches(query)[0]?.player : null) ?? null;
    if (picked) {
        choose(picked);
        return;
    }
    found = null;
    closeSuggestions();
    status.textContent = query ? "No player found with this name." : "";
    render();
});

// "Next update" clock: counts down to the next measurement round; rolls a day forward once it passes.
function startCountdown() {
    const first = Date.parse(data.next ?? "");
    if (Number.isNaN(first)) {
        return;
    }
    const day = 86400000;
    const boxes = ["days", "hours", "minutes", "seconds"].map(part => document.querySelector(`#countdown_${part}`));
    // Life orb, the game's own way: #lifeMeter is the dark cover over the red orb. A full day left
    // means no cover (orb full of blood); the cover grows from the top as the next update nears.
    const lifeCover = document.querySelector("#lifeMeter");
    const orbHeight = 32;
    const tick = () => {
        const now = Date.now();
        const target = first > now ? first : first + Math.ceil((now - first + 1) / day) * day;
        const left = Math.floor((target - now) / 1000);
        const parts = [Math.floor(left / 86400), Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60];
        boxes.forEach((box, index) => { box.textContent = String(parts[index]).padStart(2, "0"); });
        const full = Math.min(1, (target - now) / day);
        lifeCover.style.height = `${Math.round(orbHeight * (1 - full))}px`;
        document.querySelector("#paymentPromo").title =
            `Next ranking update: ${new Date(target).toLocaleString("en-GB", {dateStyle: "medium", timeStyle: "short"})}`;
    };
    tick();
    setInterval(tick, 1000);
}

const controls = [offset, search, document.querySelector("#submitSearch"), ...sorts];
controls.forEach(control => { control.disabled = !data.players.length; });
status.textContent = data.players.length ? "" : "No ranking data yet.";
if (data.updated) {
    document.querySelector("#updated").textContent = `last update ${data.updated} · created just for fun`;
}
update();
startCountdown();
