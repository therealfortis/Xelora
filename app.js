const config = window.XELORA_CONFIG;
if (!config) throw new Error("Could not load config.js.");

const settingsDialog = document.querySelector("#settings-dialog");
const reportDialog = document.querySelector("#report-dialog");
const reportForm = document.querySelector("#report-form");
const classroomIconInput = document.querySelector("#classroom-icon");
const compactCardsInput = document.querySelector("#compact-cards");
const reduceMotionInput = document.querySelector("#reduce-motion");
const siteIcon = document.querySelector("#site-icon");
const gameGrid = document.querySelector("#game-grid");
const gameSearch = document.querySelector("#game-search");
const clearSearch = document.querySelector("#clear-search");
const gameCount = document.querySelector("#game-count");
const noGames = document.querySelector("#no-games");
const gameView = document.querySelector("#game-view");
const gameFrame = document.querySelector("#game-frame");
const fullscreenButton = document.querySelector("#toggle-game-fullscreen");
const gameNote = document.querySelector("#game-note");
const gameViewTitle = document.querySelector("#game-view-title");
const gamesSection = document.querySelector(".games-section");
const hero = document.querySelector(".hero");
const brandLink = document.querySelector(".brand");
const brandImage = brandLink.querySelector("img");
const games = config.games;
const gamesBySlug = new Map(games.map((game) => [
  (game.slug || game.path.split("/")[0]).toLowerCase(),
  game
]));

function getSiteBasePath() {
  const segments = window.location.pathname.split("/").filter(Boolean);
  const routeIndex = segments.findIndex((segment, index) =>
    segment.toLowerCase() === "games" && segments.length - index <= 2
  );
  if (routeIndex >= 0) {
    return segments.slice(0, routeIndex).length
      ? `/${segments.slice(0, routeIndex).join("/")}`
      : "";
  }
  if (window.location.hostname.endsWith(".github.io") && segments.length) {
    return `/${segments[0]}`;
  }
  return "";
}

const siteBasePath = getSiteBasePath();

function getAssetUrl(fileName) {
  return window.location.protocol === "file:" ? fileName : `${siteBasePath}/${fileName}`;
}

function getGameUrl(game) {
  if (game.url) return game.url;
  const host = game.host || config.defaultGameHost;
  return `https://${host}.github.io/games/${game.path}`;
}

function renderGames() {
  const query = gameSearch.value.trim().toLowerCase();
  const filteredGames = games.filter((game) =>
    game.title.toLowerCase().includes(query) ||
    game.path.toLowerCase().includes(query)
  );
  gameGrid.replaceChildren();

  filteredGames.forEach((game) => {
    const slug = (game.slug || game.path.split("/")[0]).toLowerCase();
    const card = document.createElement("a");
    card.className = "game-card";
    card.href = game.direct
      ? getGameUrl(game)
      : window.location.protocol === "file:"
        ? getGameUrl(game)
        : `${siteBasePath}/games/${slug}`;
    if (game.direct) {
      card.target = "_blank";
      card.rel = "noopener noreferrer";
    }
    card.setAttribute("aria-label", `Play ${game.title}`);

    const art = document.createElement("span");
    art.className = "game-art";
    art.style.setProperty("--game-color", game.color || "#7c62d9");
    const mark = document.createElement("span");
    mark.className = "game-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = game.mark || "🎮";
    art.append(mark);

    const info = document.createElement("span");
    info.className = "game-info";
    const title = document.createElement("span");
    title.className = "game-title";
    title.textContent = game.title;
    const arrow = document.createElement("span");
    arrow.className = "game-arrow";
    arrow.textContent = "↗";
    info.append(title, arrow);
    card.append(art, info);
    gameGrid.append(card);
  });

  gameCount.textContent = query
    ? `${filteredGames.length} of ${games.length} games`
    : `${games.length} games`;
  noGames.hidden = filteredGames.length > 0;
  clearSearch.hidden = !gameSearch.value;
}

function getSavedSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("xelora-settings") || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem("xelora-settings", JSON.stringify(settings));
  } catch (error) {
    console.error("Could not save site settings.", error);
  }
}

function applySettings(settings) {
  const classroomBranding = Boolean(settings.classroomIcon);
  const name = classroomBranding ? config.classroomName : config.siteName;
  document.title = name;
  classroomIconInput.checked = classroomBranding;
  compactCardsInput.checked = Boolean(settings.compactCards);
  reduceMotionInput.checked = Boolean(settings.reduceMotion);
  document.body.classList.toggle("compact-cards", Boolean(settings.compactCards));
  document.body.classList.toggle("reduce-motion", Boolean(settings.reduceMotion));
  brandImage.src = getAssetUrl(config.siteIcon);
  siteIcon.href = getAssetUrl(classroomBranding ? config.classroomIcon : config.siteIcon);
}

function renderGameRoute() {
  if (window.location.protocol !== "file:") {
    brandLink.href = `${siteBasePath}/`;
    document.querySelector("#back-to-games").href = `${siteBasePath}/`;
    document.querySelector("#browse-games-link").href = `${siteBasePath}/games`;
    document.querySelector("#home-browse-games").href = `${siteBasePath}/games`;
  }

  let route = window.location.pathname.slice(siteBasePath.length);
  if (route === "/index.html") route = "/";
  if (/^\/?$/i.test(route)) {
    hero.hidden = false;
    gamesSection.hidden = true;
    gameView.hidden = true;
    return;
  }
  if (/^\/games\/?$/i.test(route)) {
    hero.hidden = true;
    gamesSection.hidden = false;
    gameView.hidden = true;
    return;
  }

  const match = route.match(/^\/games\/([a-z0-9-]+)\/?$/i);
  if (!match) return;

  const game = gamesBySlug.get(match[1].toLowerCase());
  if (!game) return;

  hero.hidden = true;
  gamesSection.hidden = true;
  gameView.hidden = false;
  gameViewTitle.textContent = game.title;
  gameFrame.title = `${game.title} game`;
  gameFrame.src = getGameUrl(game);
  gameFrame.style.aspectRatio = game.frame || "16 / 9";
}

const routeFromFallback = new URLSearchParams(window.location.search).get("route");
if (routeFromFallback && /^games(?:\/[a-z0-9-]+)?\/?$/i.test(routeFromFallback)) {
  window.history.replaceState(null, "", `${siteBasePath}/${routeFromFallback}`);
}

applySettings(getSavedSettings());
renderGames();
renderGameRoute();
document.querySelector("#copyright-year").textContent = new Date().getFullYear();
document.querySelector("#discord-footer").href = config.discordInviteUrl;
document.querySelector("#discord-join").href = config.discordInviteUrl;
document.querySelector("#site-version").textContent = config.siteVersion;

gameSearch.addEventListener("input", renderGames);
clearSearch.addEventListener("click", () => {
  gameSearch.value = "";
  renderGames();
  gameSearch.focus();
});

document.querySelector("#open-settings").addEventListener("click", () => {
  settingsDialog.showModal();
});

[classroomIconInput, compactCardsInput, reduceMotionInput].forEach((input) => {
  input.addEventListener("change", () => {
    const settings = {
      classroomIcon: classroomIconInput.checked,
      compactCards: compactCardsInput.checked,
      reduceMotion: reduceMotionInput.checked
    };
    applySettings(settings);
    saveSettings(settings);
  });
});

function openReportDialog() {
  document.querySelector("#report-status").textContent = "";
  reportDialog.showModal();
}
document.querySelector("#open-report").addEventListener("click", openReportDialog);
document.querySelector("#home-report").addEventListener("click", openReportDialog);

document.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => button.closest("dialog").close());
});

[settingsDialog, reportDialog].forEach((dialog) => {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
});

reportForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const details = document.querySelector("#report-details").value.trim();
  if (!details) return;

  const submitButton = reportForm.querySelector('button[type="submit"]');
  const status = document.querySelector("#report-status");
  submitButton.disabled = true;
  status.textContent = "Sending report…";

  try {
    const response = await fetch(config.bugReports.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": config.bugReports.publishableKey
      },
      body: JSON.stringify({ details })
    });
    const result = await response.json();
    if (!response.ok) {
      status.textContent = result.error || "The report could not be sent.";
      return;
    }
    reportForm.reset();
    status.textContent = "Report sent.";
  } catch (error) {
    console.error("Could not send the bug report.", error);
    status.textContent = "Could not reach the report server.";
  } finally {
    submitButton.disabled = false;
  }
});

function updateFullscreenButton() {
  const isFullscreen = document.fullscreenElement === gameFrame;
  fullscreenButton.textContent = isFullscreen ? "Exit fullscreen" : "Fullscreen";
}

fullscreenButton.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement === gameFrame) {
      await document.exitFullscreen();
    } else {
      await gameFrame.requestFullscreen();
    }
  } catch {
    gameNote.textContent = "Fullscreen could not be opened by this browser.";
    gameNote.hidden = false;
  }
});
document.addEventListener("fullscreenchange", updateFullscreenButton);
