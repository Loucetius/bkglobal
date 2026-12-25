// Each version keeps the same parts but seats the countdown and the search box in a different place.
(() => {
    "use strict";
    const seats = {
    };
    const parts = {clock: document.querySelector(".clock"), search: document.querySelector("#searchBox")};
    const home = {clock: "#seat-tag", search: "#seat-search"};
    const place = () => {
        const wanted = seats[document.body.dataset.theme] ?? {};
        for (const [name, part] of Object.entries(parts)) {
            const seat = document.querySelector(wanted[name] ?? home[name]);
            if (part.parentElement !== seat) seat.append(part);
        }
    };
    new MutationObserver(place).observe(document.body, {attributes: true, attributeFilter: ["data-theme"]});
    place();
})();
