    const config = window.XELORA_CONFIG;
    if (!config) throw new Error("Could not load config.js.");

    const settingsDialog = document.querySelector("#settings-dialog");
    const reportDialog = document.querySelector("#report-dialog");
    const settingsForm = document.querySelector("#settings-form");
    const reportForm = document.querySelector("#report-form");
    const classroomIconInput = document.querySelector("#classroom-icon");
    const showBlankTabInput = document.querySelector("#show-blank-tab");
    const compactCardsInput = document.querySelector("#compact-cards");
    const reduceMotionInput = document.querySelector("#reduce-motion");
    const blankTabLink = document.querySelector("#blank-tab-link");
    const siteIcon = document.querySelector("#site-icon");
    const defaultName = config.siteName;
    let pageOpenedAt = performance.now();
    const siteBasePath = getSiteBasePath();
    const gameGrid = document.querySelector("#game-grid");
    const gameSearch = document.querySelector("#game-search");
    const gameCount = document.querySelector("#game-count");
    const noGames = document.querySelector("#no-games");
    const gameView = document.querySelector("#game-view");
    const gameFrame = document.querySelector("#game-frame");
    const fullscreenButton = document.querySelector("#toggle-game-fullscreen");
    const gameNote = document.querySelector("#game-note");
    const gameViewTitle = document.querySelector("#game-view-title");
    const hero = document.querySelector(".hero");
    const gamesSection = document.querySelector(".games-section");
    const brandLink = document.querySelector(".brand");
    const brandImage = brandLink.querySelector("img");
    const games = config.games;
    const gamesBySlug = new Map(games.map((game) => [
      (game.slug || game.path.split("/")[0]).toLowerCase(),
      game
    ]));

    function getGameUrl(game) {
      if (game.url) return game.url;
      const host = game.host || config.defaultGameHost;
      return `https://${host}.github.io/games/${game.path}`;
    }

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

    function getAssetUrl(fileName) {
      if (window.location.protocol === "file:") return fileName;
      return `${siteBasePath}/${fileName}`;
    }

    function renderSeasonalEffects() {
      const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";
      const basePath = siteBasePath.replace(/\/+$/, "");
      const isHomePage = currentPath === (basePath || "/") ||
        currentPath === `${basePath}/index.html` ||
        (window.location.protocol === "file:" && currentPath.endsWith("/index.html"));
      if (!isHomePage || document.body.classList.contains("reduce-motion") ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
      }

      const themes = config.seasonalEffects || {};
      const particleTypes = [];
      if (themes.christmas) particleTypes.push({ className: "snow", character: "❄" });
      if (themes.fall) particleTypes.push({ className: "fall-leaf", character: "🍂" });
      if (themes.stPatricks) particleTypes.push({ className: "green-leaf", character: "🍃" });
      if (!particleTypes.length) return;

      const effects = document.createElement("div");
      effects.className = "seasonal-effects";
      effects.setAttribute("aria-hidden", "true");

      for (let index = 0; index < 28; index += 1) {
        const type = particleTypes[index % particleTypes.length];
        const particle = document.createElement("span");
        particle.className = `seasonal-particle seasonal-particle--${type.className}`;
        particle.textContent = type.character;
        particle.style.setProperty("--left", `${Math.random() * 100}%`);
        particle.style.setProperty("--size", `${12 + Math.random() * 13}px`);
        particle.style.setProperty("--duration", `${14 + Math.random() * 16}s`);
        particle.style.setProperty("--delay", `${Math.random() * -30}s`);
        particle.style.setProperty("--drift", `${Math.random() * 180 - 90}px`);
        particle.style.setProperty("--spin", `${Math.random() * 720 - 360}deg`);
        effects.append(particle);
      }

      document.body.append(effects);
    }

    function renderGames() {
      const query = gameSearch.value.trim().toLowerCase();
      const filteredGames = games.filter((game) =>
        game.title.toLowerCase().includes(query) || game.path.toLowerCase().includes(query)
      );
      gameGrid.replaceChildren();

      filteredGames.forEach((game) => {
        const slug = (game.slug || game.path.split("/")[0]).toLowerCase();
        const card = document.createElement("a");
        card.className = "game-card";
        card.href = window.location.protocol === "file:"
          ? getGameUrl(game)
          : `${siteBasePath}/games/${slug}`;
        card.target = "_blank";
        card.rel = "noopener noreferrer";
        card.style.setProperty("--game-color", game.color);
        card.setAttribute("aria-label", `Play ${game.title} in a new tab`);

        const art = document.createElement("span");
        art.className = "game-art";
        art.setAttribute("aria-hidden", "true");
        const mark = document.createElement("span");
        mark.className = "game-mark";
        mark.textContent = game.mark;
        art.append(mark);

        const info = document.createElement("span");
        info.className = "game-info";
        const title = document.createElement("span");
        title.className = "game-title";
        title.textContent = game.title;
        const arrow = document.createElement("span");
        arrow.className = "game-arrow";
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = "↗";
        info.append(title, arrow);
        card.append(art, info);
        gameGrid.append(card);
      });

      gameCount.textContent = query
        ? `${filteredGames.length} of ${games.length} games`
        : `${games.length} games`;
      noGames.hidden = filteredGames.length > 0;
    }

    function applySettings(settings) {
      const classroomBranding = Boolean(settings.classroomIcon);
      const showBlankTab = typeof settings.showBlankTab === "boolean"
        ? settings.showBlankTab
        : config.showBlankTabByDefault;
      const name = classroomBranding
        ? config.classroomName
        : defaultName;
      document.title = name;
      classroomIconInput.checked = classroomBranding;
      showBlankTabInput.checked = showBlankTab;
      compactCardsInput.checked = Boolean(settings.compactCards);
      reduceMotionInput.checked = Boolean(settings.reduceMotion);
      blankTabLink.hidden = !showBlankTab;
      document.body.classList.toggle("compact-cards", Boolean(settings.compactCards));
      document.body.classList.toggle("reduce-motion", Boolean(settings.reduceMotion));
      brandImage.src = getAssetUrl(config.siteIcon);
      siteIcon.href = getAssetUrl(classroomBranding ? config.classroomIcon : config.siteIcon);
    }

    function renderGameRoute() {
      if (window.location.protocol !== "file:") {
        brandLink.href = `${siteBasePath}/`;
        document.querySelector("#back-to-games").href = `${siteBasePath}/games`;
        document.querySelector("#browse-games-link").href = `${siteBasePath}/games`;
      }

      const route = window.location.pathname.slice(siteBasePath.length);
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
    }

    const routeFromFallback = new URLSearchParams(window.location.search).get("route");
    if (routeFromFallback && /^games(?:\/[a-z0-9-]+)?\/?$/i.test(routeFromFallback)) {
      window.history.replaceState(null, "", `${siteBasePath}/${routeFromFallback}`);
    }

    function updateFullscreenButton() {
      const isFullscreen = document.fullscreenElement === gameFrame;
      fullscreenButton.textContent = isFullscreen ? "Exit fullscreen" : "Fullscreen";
      fullscreenButton.setAttribute("aria-label", isFullscreen ? "Exit fullscreen" : "Enter fullscreen");
    }

    fullscreenButton.addEventListener("click", async () => {
      if (!document.fullscreenEnabled || !gameFrame.requestFullscreen) {
        gameNote.textContent = "Fullscreen is not supported by this browser.";
        gameNote.hidden = false;
        return;
      }

      try {
        if (document.fullscreenElement === gameFrame) {
          await document.exitFullscreen();
        } else {
          await gameFrame.requestFullscreen();
        }
      } catch (error) {
        console.error("Could not change fullscreen mode.", error);
        gameNote.textContent = "Could not enter fullscreen. Your browser may block fullscreen for this game.";
        gameNote.hidden = false;
      }
    });
    document.addEventListener("fullscreenchange", updateFullscreenButton);
    document.querySelector("#discord-join").href = config.discordInviteUrl;
    document.querySelector("#discord-footer").href = config.discordInviteUrl;
    document.querySelector("#classroom-name-label").textContent = config.classroomName;
    document.querySelector("#classroom-name-help").textContent = config.classroomName;
    document.querySelector("#site-version").textContent = config.siteVersion;

    try {
      const savedSettings = JSON.parse(localStorage.getItem("xelora-settings") || "{}");
      applySettings(savedSettings && typeof savedSettings === "object" ? savedSettings : {});
    } catch (error) {
      console.error("Could not load saved site settings.", error);
      applySettings({});
    }

    renderGames();
    renderGameRoute();
    renderSeasonalEffects();
    gameSearch.addEventListener("input", renderGames);

    document.querySelector("#open-settings").addEventListener("click", () => {
      document.querySelector("#settings-status").textContent = "";
      settingsDialog.showModal();
    });

    document.querySelector("#open-report").addEventListener("click", () => {
      document.querySelector("#report-status").textContent = "";
      reportDialog.showModal();
    });

    document.querySelectorAll("[data-close]").forEach((button) => {
      button.addEventListener("click", () => button.closest("dialog").close());
    });

    [settingsDialog, reportDialog].forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
      });
    });

    settingsForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const settings = {
        classroomIcon: classroomIconInput.checked,
        showBlankTab: showBlankTabInput.checked,
        compactCards: compactCardsInput.checked,
        reduceMotion: reduceMotionInput.checked
      };

      applySettings(settings);

      try {
        localStorage.setItem("xelora-settings", JSON.stringify(settings));
        document.querySelector("#settings-status").textContent = "Settings saved in this browser.";
        window.setTimeout(() => settingsDialog.close(), 550);
      } catch (error) {
        console.error("Could not save site settings.", error);
        document.querySelector("#settings-status").textContent = "Applied in this tab, but could not be saved for future visits.";
      }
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
          body: JSON.stringify({
            details,
            timeOnSiteSeconds: Math.floor((performance.now() - pageOpenedAt) / 1000),
            siteVersion: config.siteVersion
          })
        });
        const result = await response.json();
        if (!response.ok) {
          status.textContent = result.error || "The report could not be sent.";
          return;
        }

        reportForm.reset();
        status.textContent = "Report sent. Thanks for helping improve Xelora!";
      } catch (error) {
        console.error("Could not send the bug report.", error);
        status.textContent = "Could not reach the report server. Please try again later.";
      } finally {
        submitButton.disabled = false;
      }
    });

    let visitReported = false;
    function reportVisit() {
      if (visitReported) return;
      visitReported = true;

      const visitSeconds = Math.floor((performance.now() - pageOpenedAt) / 1000);
      let totalSeconds = visitSeconds;
      try {
        const savedTotal = Number(localStorage.getItem("xelora-total-time-seconds"));
        if (Number.isFinite(savedTotal) && savedTotal >= 0) totalSeconds += savedTotal;
        localStorage.setItem("xelora-total-time-seconds", String(totalSeconds));
      } catch (error) {
        console.error("Could not save total time on site.", error);
      }

      const payload = JSON.stringify({
        type: "visit",
        timeOnSiteSeconds: visitSeconds,
        totalTimeOnSiteSeconds: totalSeconds,
        page: window.location.pathname + window.location.search
      });
      fetch(config.visitTrackingEndpoint || "/api/visit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": config.bugReports.publishableKey
        },
        body: payload,
        keepalive: true
      }).then((response) => {
        if (!response.ok) console.error("Could not send website visit notification.", response.status);
      }).catch((error) => console.error("Could not send website visit notification.", error));
    }

    window.addEventListener("pagehide", reportVisit);
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) {
        visitReported = false;
        pageOpenedAt = performance.now();
      }
    });
  