/**
 * Premium Movie Explorer - Upgraded Application Logic
 * Powered by TMDB API & jQuery 3.7.1
 */

$(document).ready(function () {
    // --- TMDB API Config ---
    const TMDB_BASE_URL = "https://api.themoviedb.org/3";
    const TMDB_IMG_URL = "https://image.tmdb.org/t/p/w500";
    const TMDB_BACKDROP_URL = "https://image.tmdb.org/t/p/w1280";
    const FALLBACK_POSTER = "https://images.unsplash.com/photo-1594909122845-11baa439b7bf?auto=format&fit=crop&w=500&q=80";

    // --- State Variables ---
    let favorites = JSON.parse(localStorage.getItem("favorite_movies")) || [];
    let recentSearches = JSON.parse(localStorage.getItem("recent_searches")) || [];
    let recentlyViewed = JSON.parse(localStorage.getItem("recently_viewed_movies")) || [];
    let continueWatching = JSON.parse(localStorage.getItem("continue_watching_movies")) || [];
    let compareList = JSON.parse(localStorage.getItem("compare_movies")) || [];
    let genreMap = {};
    
    let currentQuery = "";
    let currentFilterMediaType = "movie";
    let searchPage = 1;
    let totalSearchPages = 1;
    let isLoadingResults = false;
    let suggestionsTimeout = null;
    let hoverTrailerTimeout = null;
    let previousView = "home";
    let currentActiveView = "home";
    
    // Voice recognition
    let recognition = null;
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        recognition = new SpeechRec();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';
    }

    // --- DOM Elements Cache ---
    const $searchForm = $("#searchForm");
    const $searchInput = $("#searchInput");
    const $clearSearchBtn = $("#clearSearchBtn");
    const $voiceSearchBtn = $("#voiceSearchBtn");
    const $suggestionsContainer = $("#suggestionsContainer");
    const $suggestionsList = $("#suggestionsList");
    const $recentSearchesContainer = $("#recentSearchesContainer");
    const $recentSearchesList = $("#recentSearchesList");
    const $homeView = $("#homeView");
    const $searchView = $("#searchView");
    const $detailsView = $("#detailsView");
    const $compareView = $("#compareView");
    const $favoritesView = $("#favoritesView");
    const $btnBackToTop = $("#btnBackToTop");
    const $themeCheckbox = $("#themeCheckbox");
    const $progressBar = $("#topProgressBar");
    
    // Counters
    const $favCounter = $("#favCounter");
    const $compareCounter = $("#compareCounter");

    // Modal Objects
    const $trailerModal = new bootstrap.Modal(document.getElementById("trailerModal"));
    const $trailerIframe = $("#trailerIframe");
    const $voiceSearchModal = new bootstrap.Modal(document.getElementById("voiceSearchModal"));
    const $dictatedText = $("#dictatedText");

    // --- Initialization ---
    function init() {
        setupTheme();
        updateCounters();
        renderRecentSearches();
        setupGlobalAjaxLoader();
        loadCuratedHomeTrays();
        populateFilterDropdowns();
        setupEventListeners();
        setupRouting();
    }

    // --- Global AJAX Top Progress Indicator ---
    function setupGlobalAjaxLoader() {
        $(document).ajaxStart(function () {
            $progressBar.css("width", "30%").show();
        });
        $(document).ajaxSend(function () {
            $progressBar.css("width", "60%");
        });
        $(document).ajaxStop(function () {
            $progressBar.css("width", "100%");
            setTimeout(() => $progressBar.css("width", "0%").hide(), 300);
        });
    }

    // --- State & Counters Counters ---
    function updateCounters() {
        $favCounter.text(favorites.length);
        if (compareList.length > 0) {
            $compareCounter.text(compareList.length).removeClass("d-none");
        } else {
            $compareCounter.addClass("d-none");
        }
    }

    // --- Toast Alerts ---
    function showToast(message, type = "success") {
        const toastId = `toast-${Date.now()}`;
        const toastHTML = `
            <div id="${toastId}" class="toast align-items-center border-0 shadow-lg animate-fade-in" role="alert" aria-live="assertive" aria-atomic="true" data-bs-delay="3000">
                <div class="d-flex">
                    <div class="toast-body d-flex align-items-center gap-2">
                        <i class="bi ${type === 'success' ? 'bi-check-circle-fill text-success' : 'bi-exclamation-triangle-fill text-danger'} fs-5"></i>
                        <span>${message}</span>
                    </div>
                    <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
                </div>
            </div>
        `;
        $("#toastContainer").append(toastHTML);
        const toastEl = document.getElementById(toastId);
        const bsToast = new bootstrap.Toast(toastEl);
        bsToast.show();
        
        // Remove from DOM on hidden
        toastEl.addEventListener('hidden.bs.toast', function () {
            $(this).remove();
        });
    }

    // --- Theme Control ---
    function setupTheme() {
        const savedTheme = localStorage.getItem("theme") || "dark";
        setTheme(savedTheme);
    }

    function setTheme(theme) {
        document.documentElement.setAttribute("data-bs-theme", theme);
        localStorage.setItem("theme", theme);
        $themeCheckbox.prop("checked", theme === "dark");
    }

    // --- View Routing (SPA Router) ---
    function navigateToView(viewName) {
        if (currentActiveView !== viewName) {
            previousView = currentActiveView;
        }
        currentActiveView = viewName;
        
        // Hide all views
        $(".view-section").addClass("d-none").removeClass("active-view");
        $(`#${viewName}View`).removeClass("d-none").addClass("active-view animate-fade-in");
        
        // Update navbar active state
        $(".navbar-nav .nav-link").removeClass("active");
        if (viewName === "home") $("#navHomeLink").addClass("active");
        if (viewName === "favorites") $("#navFavoritesLink").addClass("active");
        if (viewName === "compare") $("#navCompareLink").addClass("active");
        
        // Scroll to top
        window.scrollTo({ top: 0, behavior: "smooth" });
        
        // Handle specific view openings
        if (viewName === "favorites") renderFavorites();
        if (viewName === "compare") renderComparisonTable();
    }

    function setupRouting() {
        // Hash triggers
        $(window).on("hashchange", function () {
            const hash = window.location.hash;
            if (hash === "#favorites") navigateToView("favorites");
            else if (hash === "#compare") navigateToView("compare");
            else if (hash.startsWith("#movie-") || hash.startsWith("#tv-")) {
                const parts = hash.split("-");
                const type = parts[0].replace("#", "");
                const id = parts[1];
                loadMovieDetails(id, type);
            } else {
                navigateToView("home");
            }
        });
        
        // Initial route trigger
        $(window).trigger("hashchange");
    }

    // --- Curated TMDB Trays loading (Home Screen) ---
    function loadCuratedHomeTrays() {
        // Load Weekly Trending Hero Backdrop + Carousel
        $.ajax({
            url: `${TMDB_BASE_URL}/trending/movie/week?api_key=${API_KEY}`,
            method: "GET",
            success: function (data) {
                if (data.results && data.results.length > 0) {
                    const topTrending = data.results[0];
                    // Parallax Hero Backdrop
                    $("#heroBackdrop").css("background-image", `radial-gradient(circle at center, rgba(11, 15, 25, 0.2) 0%, var(--bg-color) 92%), url('${TMDB_BACKDROP_URL}${topTrending.backdrop_path}')`);
                    
                    // Render Trending slider
                    renderScrollTray(data.results, "trendingTray", "movie");
                }
            }
        });

        // Load Popular Movies
        fetchCuratedTray("/movie/popular", "popularTray", "movie");
        // Load Now Playing
        fetchCuratedTray("/movie/now_playing", "nowPlayingTray", "movie");
        // Load Top Rated
        fetchCuratedTray("/movie/top_rated", "topRatedTray", "movie");
        // Load Upcoming
        fetchCuratedTray("/movie/upcoming", "upcomingTray", "movie");

        // Load LocalStorage shelves
        renderLocalStorageTray(continueWatching, "continueWatchingTray", "continueWatchingSection");
        renderLocalStorageTray(recentlyViewed, "recentlyViewedTray", "recentlyViewedSection");
    }

    function fetchCuratedTray(endpoint, trayId, type) {
        $.ajax({
            url: `${TMDB_BASE_URL}${endpoint}?api_key=${API_KEY}`,
            method: "GET",
            success: function (data) {
                if (data.results) {
                    renderScrollTray(data.results, trayId, type);
                }
            }
        });
    }

    // --- DOM Card Rendering Helpers ---
    function renderScrollTray(items, trayId, type) {
        const $tray = $(`#${trayId}`);
        $tray.empty();
        
        items.forEach(item => {
            const cardHTML = createMovieCardHTML(item, type);
            $tray.append(cardHTML);
        });
    }

    function createMovieCardHTML(item, type = "movie") {
        const id = item.id;
        const title = item.title || item.name || "Untitled";
        const date = item.release_date || item.first_air_date || "";
        const year = date ? date.split("-")[0] : "N/A";
        const rating = item.vote_average ? item.vote_average.toFixed(1) : "0.0";
        const voteCount = item.vote_count || 0;
        const lang = item.original_language ? item.original_language.toUpperCase() : "EN";
        const posterUrl = item.poster_path ? `${TMDB_IMG_URL}${item.poster_path}` : FALLBACK_POSTER;
        const isFav = favorites.some(fav => fav.id === id);
        const isCompared = compareList.some(comp => comp.id === id);

        let genreNames = "";
        if (item.genres && item.genres.length > 0) {
            genreNames = item.genres.map(g => g.name).slice(0, 2).join(", ");
        } else if (item.genre_ids && item.genre_ids.length > 0) {
            genreNames = item.genre_ids.map(id => genreMap[id]).filter(name => name).slice(0, 2).join(", ");
        }
        if (!genreNames) genreNames = type.toUpperCase();

        const overview = item.overview || "No synopsis available.";

        return `
            <div class="col movie-card-col" data-id="${id}" data-type="${type}">
                <div class="card border-0 card-hover-effect">
                    <div class="movie-poster-container">
                        <img src="${posterUrl}" class="movie-poster-img" alt="${title}" loading="lazy">
                        
                        <!-- Hover Trailer Container -->
                        <div class="hover-trailer-container"></div>

                        <!-- Permanent bottom gradient footer -->
                        <div class="movie-card-gradient-footer">
                            <h6 class="movie-card-title text-white fw-bold mb-1 text-truncate">${title}</h6>
                            <div class="d-flex justify-content-between align-items-center fs-8 text-light-50">
                                <span><i class="bi bi-calendar3 me-1"></i>${year}</span>
                                <span class="text-warning"><i class="bi bi-star-fill me-1"></i>${rating}</span>
                            </div>
                        </div>

                        <!-- Hover Overlay -->
                        <div class="movie-card-hover-overlay">
                            <span class="badge bg-danger align-self-start text-uppercase px-2.5 py-1 fs-8 rounded-pill mb-2">${type}</span>
                            <h6 class="text-white fw-bold mb-1 text-truncate">${title}</h6>
                            <div class="text-warning fs-8 mb-2"><i class="bi bi-star-fill me-1"></i>${rating} <span class="text-muted fs-9">(${voteCount.toLocaleString()} votes)</span></div>
                            <p class="text-light-50 fs-8 mb-2 text-truncate-2" title="${overview}">${overview}</p>
                            <div class="text-danger fw-semibold fs-9 text-uppercase tracking-wider mb-3 text-truncate">${genreNames}</div>
                            <button class="btn btn-danger btn-sm rounded-pill w-100 fw-semibold view-details-trigger py-1.5 shadow-sm mt-auto" data-id="${id}" data-type="${type}">
                                <i class="bi bi-info-circle me-1"></i>View Details
                            </button>
                        </div>

                        <!-- Favorite Heart Badge -->
                        <button class="fav-btn-overlay ${isFav ? 'active' : ''}" data-id="${id}" data-type="${type}" title="${isFav ? 'Remove from Favorites' : 'Add to Favorites'}">
                            <i class="bi ${isFav ? 'bi-heart-fill' : 'bi-heart'}"></i>
                        </button>
                        <!-- Compare Badge -->
                        <button class="compare-btn-overlay ${isCompared ? 'active' : ''}" data-id="${id}" data-type="${type}" title="Compare Movie">
                            <i class="bi bi-shuffle"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    // --- Search Autocomplete Live Suggestions ---
    function fetchLiveSuggestions(query) {
        if (!query || query.length < 3) {
            $suggestionsContainer.addClass("d-none");
            return;
        }

        $.ajax({
            url: `${TMDB_BASE_URL}/search/multi?api_key=${API_KEY}&query=${encodeURIComponent(query)}`,
            method: "GET",
            success: function (response) {
                if (response.results && response.results.length > 0) {
                    $suggestionsList.empty();
                    const filtered = response.results.filter(item => item.media_type === "movie" || item.media_type === "tv").slice(0, 5);
                    
                    if (filtered.length > 0) {
                        filtered.forEach(item => {
                            const posterUrl = item.poster_path ? `${TMDB_IMG_URL}${item.poster_path}` : FALLBACK_POSTER;
                            const title = item.title || item.name || "Untitled";
                            const date = item.release_date || item.first_air_date || "";
                            const year = date ? date.split("-")[0] : "N/A";
                            const rating = item.vote_average ? item.vote_average.toFixed(1) : "0.0";
                            
                            $suggestionsList.append(`
                                <div class="list-group-item d-flex align-items-center justify-content-between gap-3 suggestion-item" data-id="${item.id}" data-type="${item.media_type}" data-title="${title}">
                                    <div class="d-flex align-items-center gap-3">
                                        <img src="${posterUrl}" alt="${title}" width="36" height="50" style="object-fit: cover;" class="rounded">
                                        <div>
                                            <div class="fw-semibold text-white text-truncate" style="max-width: 320px;">${title}</div>
                                            <small class="text-muted">${year} &bull; <span class="text-uppercase text-danger fs-8">${item.media_type}</span></small>
                                        </div>
                                    </div>
                                    <span class="badge badge-rating px-2 py-1 fs-8 rounded"><i class="bi bi-star-fill text-warning me-1"></i>${rating}</span>
                                </div>
                            `);
                        });
                        $suggestionsContainer.removeClass("d-none");
                    } else {
                        $suggestionsContainer.addClass("d-none");
                    }
                } else {
                    $suggestionsContainer.addClass("d-none");
                }
            },
            error: function () {
                $suggestionsContainer.addClass("d-none");
            }
        });
    }

    // --- Search & Advanced Filters (TMDB Discover Engine) ---
    function populateFilterDropdowns() {
        // Fetch Movie Genres
        $.ajax({
            url: `${TMDB_BASE_URL}/genre/movie/list?api_key=${API_KEY}`,
            method: "GET",
            success: function (data) {
                if (data.genres) {
                    data.genres.forEach(g => {
                        genreMap[g.id] = g.name;
                        $("#filterGenre").append(`<option value="${g.id}">${g.name}</option>`);
                    });
                }
            }
        });

        // Fetch TV Genres
        $.ajax({
            url: `${TMDB_BASE_URL}/genre/tv/list?api_key=${API_KEY}`,
            method: "GET",
            success: function (data) {
                if (data.genres) {
                    data.genres.forEach(g => {
                        genreMap[g.id] = g.name;
                    });
                }
            }
        });

        // Populate Years dropdown from current year down to 1920
        const currentYear = new Date().getFullYear();
        for (let y = currentYear; y >= 1920; y--) {
            $("#filterYear").append(`<option value="${y}">${y}</option>`);
        }
    }

    function executeSearchQuery(query, isNewSearch = true) {
        currentQuery = query.trim();
        $suggestionsContainer.addClass("d-none");
        
        if (currentQuery === "") {
            showToast("Please enter a movie title to search.", "error");
            return;
        }

        navigateToView("search");

        if (isNewSearch) {
            searchPage = 1;
            $("#searchResultsGrid").empty();
            $("#emptyState").addClass("d-none");
            $("#searchAlerts").empty();
            isLoadingResults = true;
            $("#searchSkeleton").removeClass("d-none");
        }

        saveRecentSearch(currentQuery);

        $.ajax({
            url: `${TMDB_BASE_URL}/search/multi?api_key=${API_KEY}&query=${encodeURIComponent(currentQuery)}&page=${searchPage}`,
            method: "GET",
            success: function (response) {
                $("#searchSkeleton").addClass("d-none");
                isLoadingResults = false;
                
                if (response.results && response.results.length > 0) {
                    const filtered = response.results.filter(item => item.media_type === "movie" || item.media_type === "tv");
                    totalSearchPages = response.total_pages;

                    $("#searchResultsCount").text(`${response.total_results} Results`);
                    $("#searchResultsHeader").text(`Search Results for "${currentQuery}"`);
                    
                    if (filtered.length > 0) {
                        filtered.forEach(item => {
                            $("#searchResultsGrid").append(createMovieCardHTML(item, item.media_type));
                        });
                    } else {
                        if (isNewSearch) renderEmptySearchState();
                    }
                } else {
                    if (isNewSearch) renderEmptySearchState();
                }
            },
            error: function () {
                $("#searchSkeleton").addClass("d-none");
                isLoadingResults = false;
                showSearchErrorAlert("Network Error", "Failed to connect to the TMDB servers. Please check your network connectivity.");
            }
        });
    }

    // Trigger TMDB Discover (Filters Sidebar)
    function executeFilterQuery() {
        navigateToView("search");
        
        searchPage = 1;
        $("#searchResultsGrid").empty();
        $("#emptyState").addClass("d-none");
        $("#searchAlerts").empty();
        $("#searchSkeleton").removeClass("d-none");
        isLoadingResults = true;

        const mediaType = $("#filterMediaType").val(); // movie or tv
        const genre = $("#filterGenre").val();
        const year = $("#filterYear").val();
        const lang = $("#filterLanguage").val();
        const rating = $("#filterRating").val();
        const sort = $("#filterSort").val();

        let discoverURL = `${TMDB_BASE_URL}/discover/${mediaType}?api_key=${API_KEY}&vote_average.gte=${rating}&sort_by=${sort}&page=${searchPage}`;
        if (genre) discoverURL += `&with_genres=${genre}`;
        if (year) {
            if (mediaType === "movie") discoverURL += `&primary_release_year=${year}`;
            else discoverURL += `&first_air_date_year=${year}`;
        }
        if (lang) discoverURL += `&with_original_language=${lang}`;

        $.ajax({
            url: discoverURL,
            method: "GET",
            success: function (response) {
                $("#searchSkeleton").addClass("d-none");
                isLoadingResults = false;

                if (response.results && response.results.length > 0) {
                    totalSearchPages = response.total_pages;
                    $("#searchResultsCount").text(`${response.total_results} Results`);
                    $("#searchResultsHeader").text("Filtered Discover Results");
                    
                    response.results.forEach(item => {
                        $("#searchResultsGrid").append(createMovieCardHTML(item, mediaType));
                    });
                } else {
                    renderEmptySearchState();
                }
            },
            error: function () {
                $("#searchSkeleton").addClass("d-none");
                isLoadingResults = false;
                showSearchErrorAlert("Filter Error", "Failed to apply filter settings. Please try again.");
            }
        });
    }

    function renderEmptySearchState() {
        $("#searchResultsCount").text("0 Results");
        $("#emptyState").removeClass("d-none");
        
        // Suggest generic search keywords
        const suggestions = ["Avengers", "Batman", "Spider-Man", "Interstellar", "Star Wars"];
        const $tags = $("#emptyStateSuggestions").empty().append(`<span class="text-muted fs-8 align-self-center me-2">Try:</span>`);
        
        suggestions.forEach(s => {
            $tags.append(`<span class="badge rounded-pill bg-glass tag-badge px-3 py-2 text-white" data-query="${s}">${s}</span>`);
        });
    }

    function showSearchErrorAlert(title, msg) {
        $("#searchAlerts").html(`
            <div class="alert alert-danger border-0 shadow-sm py-3 rounded-4" role="alert">
                <h5 class="fw-bold"><i class="bi bi-exclamation-triangle-fill me-2"></i>${title}</h5>
                <p class="mb-0 fs-7 opacity-75">${msg}</p>
            </div>
        `);
    }

    // --- LocalStorage shelves loading (Home Screen) ---
    function renderLocalStorageTray(itemsArray, trayId, sectionId) {
        const $tray = $(`#${trayId}`);
        const $section = $(`#${sectionId}`);
        $tray.empty();

        if (itemsArray && itemsArray.length > 0) {
            itemsArray.forEach(item => {
                $tray.append(createMovieCardHTML(item, item.media_type || "movie"));
            });
            $section.removeClass("d-none");
        } else {
            $section.addClass("d-none");
        }
    }

    // --- Fullscreen Movie Details Loading ---
    function loadMovieDetails(id, type = "movie") {
        // Show view loading animations
        navigateToView("details");
        $("#detailTitle").text("Loading Movie Details...");
        $("#detailPoster").attr("src", "");
        $("#detailsBackdrop").css("background-image", "");
        $("#detailGenres").empty();
        $("#detailCastTray").empty();
        $("#detailSimilarTray").empty();

        const detailsURL = `${TMDB_BASE_URL}/${type}/${id}?api_key=${API_KEY}&append_to_response=videos,credits,similar,recommendations`;

        $.ajax({
            url: detailsURL,
            method: "GET",
            success: function (movie) {
                // Save to recently viewed lists (LocalStorage limit 5)
                movie.media_type = type;
                saveToLocalStorageShelf(movie, "recently_viewed_movies", recentlyViewed);
                renderLocalStorageTray(recentlyViewed, "recentlyViewedTray", "recentlyViewedSection");

                // Layout renders
                const title = movie.title || movie.name;
                const tagline = movie.tagline || "";
                const overview = movie.overview || "No synopsis available.";
                const posterUrl = movie.poster_path ? `${TMDB_IMG_URL}${movie.poster_path}` : FALLBACK_POSTER;
                const backdropUrl = movie.backdrop_path ? `${TMDB_BACKDROP_URL}${movie.backdrop_path}` : "";
                const date = movie.release_date || movie.first_air_date || "N/A";
                const year = date !== "N/A" ? date.split("-")[0] : "N/A";
                const runtime = movie.runtime ? `${movie.runtime} min` : (movie.episode_run_time ? `${movie.episode_run_time[0]} min` : "N/A");
                const lang = movie.original_language ? movie.original_language.toUpperCase() : "EN";
                const status = movie.status || "Released";
                const rating = movie.vote_average ? movie.vote_average.toFixed(1) : "0.0";
                const votes = movie.vote_count || 0;
                const budget = movie.budget ? `$${movie.budget.toLocaleString()}` : "N/A";
                const revenue = movie.revenue ? `$${movie.revenue.toLocaleString()}` : "N/A";
                
                // Set attributes
                $("#detailTitle").text(title);
                $("#detailTagline").text(tagline);
                $("#detailOverview").text(overview);
                $("#detailPoster").attr("src", posterUrl);
                
                if (backdropUrl) {
                    $("#detailsBackdrop").css("background-image", `url('${backdropUrl}')`);
                }

                $("#detailReleaseYear").html(`<i class="bi bi-calendar3 me-1.5"></i>${year}`);
                $("#detailRuntime").html(`<i class="bi bi-clock me-1.5"></i>${runtime}`);
                $("#detailLanguage").html(`<i class="bi bi-translate me-1.5"></i>${lang}`);
                $("#detailStatus").text(status);
                $("#detailRating").text(rating);
                $("#detailVoteCount").text(votes.toLocaleString());
                $("#detailBudget").text(budget);
                $("#detailRevenue").text(revenue);

                // Setup favorite / compare button states
                $("#detailFavBtn").attr("data-id", id).attr("data-type", type);
                $("#detailCompareBtn").attr("data-id", id).attr("data-type", type);
                $("#detailShareBtn").attr("data-title", title).attr("data-hash", window.location.hash);
                
                if (favorites.some(fav => fav.id === movie.id)) {
                    $("#detailFavBtn").addClass("btn-danger").removeClass("btn-outline-light").html(`<i class="bi bi-heart-fill me-1.5"></i> Favorited`);
                } else {
                    $("#detailFavBtn").removeClass("btn-danger").addClass("btn-outline-light").html(`<i class="bi bi-heart me-1.5"></i> Favorite`);
                }

                if (compareList.some(c => c.id === movie.id)) {
                    $("#detailCompareBtn").addClass("btn-primary").removeClass("btn-outline-light").html(`<i class="bi bi-shuffle me-1.5"></i> Compared`);
                } else {
                    $("#detailCompareBtn").removeClass("btn-primary").addClass("btn-outline-light").html(`<i class="bi bi-shuffle me-1.5"></i> Compare`);
                }

                // Render Genres
                if (movie.genres) {
                    movie.genres.forEach(g => {
                        $("#detailGenres").append(`<span class="badge bg-danger rounded-pill px-2.5 py-1.5 fs-8">${g.name}</span>`);
                    });
                }

                // Fetch production companies
                const companies = movie.production_companies ? movie.production_companies.map(c => c.name).join(", ") : "N/A";
                $("#detailProductionCompanies").text(companies || "N/A");

                // Crew logic (Director & Writers)
                let director = "Unknown";
                let writers = "Unknown";
                if (movie.credits && movie.credits.crew) {
                    const dirObj = movie.credits.crew.find(c => c.job === "Director");
                    if (dirObj) director = dirObj.name;
                    
                    const writerObjs = movie.credits.crew.filter(c => c.department === "Writing").slice(0, 3).map(w => w.name);
                    if (writerObjs.length > 0) writers = writerObjs.join(", ");
                }
                $("#detailDirector").text(director);
                $("#detailWriters").text(writers);

                // Render Cast
                const $castTray = $("#detailCastTray").empty();
                if (movie.credits && movie.credits.cast) {
                    const topCast = movie.credits.cast.slice(0, 10);
                    topCast.forEach(c => {
                        const avatarUrl = c.profile_path ? `${TMDB_IMG_URL}${c.profile_path}` : "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80";
                        $castTray.append(`
                            <div class="cast-avatar-card">
                                <img src="${avatarUrl}" class="cast-avatar-circle" alt="${c.name}">
                                <div class="fw-bold text-white fs-8 text-truncate mt-2" style="max-width: 100px;">${c.name}</div>
                                <div class="text-muted fs-8 text-truncate" style="max-width: 100px;">${c.character}</div>
                            </div>
                        `);
                    });
                }

                // Render Similar Recommendations
                const $similarTray = $("#detailSimilarTray").empty();
                const similarList = movie.similar ? movie.similar.results.slice(0, 8) : [];
                if (similarList.length > 0) {
                    similarList.forEach(item => {
                        $similarTray.append(createMovieCardHTML(item, type));
                    });
                } else {
                    $similarTray.append(`<p class="text-muted fs-8">No similar titles found.</p>`);
                }

                // Video Trailer setup
                let trailerKey = null;
                if (movie.videos && movie.videos.results) {
                    const trailer = movie.videos.results.find(v => v.site === "YouTube" && v.type === "Trailer");
                    if (trailer) trailerKey = trailer.key;
                }
                
                if (trailerKey) {
                    $("#detailPlayTrailerBtn").removeClass("disabled").data("key", trailerKey);
                } else {
                    $("#detailPlayTrailerBtn").addClass("disabled").data("key", "");
                }

                // Trigger automatic "Continue Watching" state addition
                saveToLocalStorageShelf(movie, "continue_watching_movies", continueWatching);
                renderLocalStorageTray(continueWatching, "continueWatchingTray", "continueWatchingSection");
            },
            error: function () {
                showToast("Failed to load details from TMDB.", "error");
                navigateToView("home");
            }
        });
    }

    // --- Save Local Storage Shelves (Generic Helper) ---
    function saveToLocalStorageShelf(movieObj, storageKey, localArray) {
        // Prevent duplication, shift to top
        const index = localArray.findIndex(item => item.id === movieObj.id);
        if (index > -1) {
            localArray.splice(index, 1);
        }
        
        // Add only critical summary fields to conserve local storage space
        const summary = {
            id: movieObj.id,
            title: movieObj.title || movieObj.name,
            release_date: movieObj.release_date || movieObj.first_air_date,
            vote_average: movieObj.vote_average,
            original_language: movieObj.original_language,
            poster_path: movieObj.poster_path,
            media_type: movieObj.media_type || "movie"
        };
        
        localArray.unshift(summary);
        const trimmed = localArray.slice(0, 8); // limit to 8
        localStorage.setItem(storageKey, JSON.stringify(trimmed));
        
        // Re-reference
        if (storageKey === "recently_viewed_movies") recentlyViewed = trimmed;
        if (storageKey === "continue_watching_movies") continueWatching = trimmed;
    }

    // --- Favorites Control ---
    function toggleFavorite(id, type = "movie") {
        id = parseInt(id);
        const index = favorites.findIndex(fav => fav.id === id);

        if (index > -1) {
            // Remove
            favorites.splice(index, 1);
            localStorage.setItem("favorite_movies", JSON.stringify(favorites));
            showToast("Removed from favorites!");
            
            // UI elements syncing
            $(`.fav-btn-overlay[data-id="${id}"]`).removeClass("active").find("i").removeClass("bi-heart-fill").addClass("bi-heart");
            if (currentActiveView === "details" && $("#detailFavBtn").attr("data-id") == id) {
                $("#detailFavBtn").removeClass("btn-danger").addClass("btn-outline-light").html(`<i class="bi bi-heart me-1.5"></i> Favorite`);
            }
        } else {
            // Fetch detailed metadata to store favorite correctly
            $.ajax({
                url: `${TMDB_BASE_URL}/${type}/${id}?api_key=${API_KEY}`,
                method: "GET",
                success: function (data) {
                    data.media_type = type;
                    favorites.push(data);
                    localStorage.setItem("favorite_movies", JSON.stringify(favorites));
                    showToast("Added to favorites!", "success");

                    $(`.fav-btn-overlay[data-id="${id}"]`).addClass("active").find("i").removeClass("bi-heart").addClass("bi-heart-fill");
                    if (currentActiveView === "details" && $("#detailFavBtn").attr("data-id") == id) {
                        $("#detailFavBtn").addClass("btn-danger").removeClass("btn-outline-light").html(`<i class="bi bi-heart-fill me-1.5"></i> Favorited`);
                    }
                    updateCounters();
                    renderFavorites();
                }
            });
            return;
        }

        updateCounters();
        renderFavorites();
    }

    function renderFavorites() {
        const $grid = $("#favoritesGrid");
        if (favorites.length === 0) {
            $("#emptyFavoritesContainer").removeClass("d-none");
            $grid.addClass("d-none");
            $("#clearAllFavoritesBtn").addClass("d-none");
        } else {
            $("#emptyFavoritesContainer").addClass("d-none");
            $grid.empty().removeClass("d-none");
            $("#clearAllFavoritesBtn").removeClass("d-none");
            
            favorites.forEach(fav => {
                $grid.append(createMovieCardHTML(fav, fav.media_type || "movie"));
            });
        }
    }

    // --- Compare Movies Drawer Logic ---
    function toggleComparisonList(id, type = "movie") {
        id = parseInt(id);
        const index = compareList.findIndex(c => c.id === id);

        if (index > -1) {
            // Remove
            compareList.splice(index, 1);
            localStorage.setItem("compare_movies", JSON.stringify(compareList));
            showToast("Removed from comparison list!");
            
            $(`.compare-btn-overlay[data-id="${id}"]`).removeClass("active");
            if (currentActiveView === "details" && $("#detailCompareBtn").attr("data-id") == id) {
                $("#detailCompareBtn").removeClass("btn-primary").addClass("btn-outline-light").html(`<i class="bi bi-shuffle me-1.5"></i> Compare`);
            }
        } else {
            if (compareList.length >= 2) {
                showToast("You can only compare up to 2 movies at once.", "error");
                return;
            }

            $.ajax({
                url: `${TMDB_BASE_URL}/${type}/${id}?api_key=${API_KEY}`,
                method: "GET",
                success: function (data) {
                    data.media_type = type;
                    compareList.push(data);
                    localStorage.setItem("compare_movies", JSON.stringify(compareList));
                    showToast("Added to comparison!", "success");

                    $(`.compare-btn-overlay[data-id="${id}"]`).addClass("active");
                    if (currentActiveView === "details" && $("#detailCompareBtn").attr("data-id") == id) {
                        $("#detailCompareBtn").addClass("btn-primary").removeClass("btn-outline-light").html(`<i class="bi bi-shuffle me-1.5"></i> Compared`);
                    }
                    updateCounters();
                    renderComparisonTable();
                }
            });
            return;
        }

        updateCounters();
        renderComparisonTable();
    }

    function renderComparisonTable() {
        if (compareList.length === 0) {
            $("#emptyCompareState").removeClass("d-none");
            $("#compareTableContainer").addClass("d-none");
            return;
        }

        $("#emptyCompareState").addClass("d-none");
        $("#compareTableContainer").removeClass("d-none");

        const m1 = compareList[0];
        const m2 = compareList[1] || null;

        // Set titles
        $("#compareCol1Title").text(m1.title || m1.name);
        $("#compareCol2Title").text(m2 ? (m2.title || m2.name) : "Select another title to compare");

        const buildRow = (label, val1, val2) => `
            <tr class="border-secondary border-opacity-15">
                <td class="fw-bold">${label}</td>
                <td class="text-center">${val1}</td>
                <td class="text-center">${val2 !== null ? val2 : "-"}</td>
            </tr>
        `;

        const poster1 = `<img src="${m1.poster_path ? TMDB_IMG_URL + m1.poster_path : FALLBACK_POSTER}" class="compare-poster" alt="">`;
        const poster2 = m2 ? `<img src="${m2.poster_path ? TMDB_IMG_URL + m2.poster_path : FALLBACK_POSTER}" class="compare-poster" alt="">` : "";

        const rating1 = `<span class="badge badge-rating px-2 py-1"><i class="bi bi-star-fill text-warning me-1"></i>${m1.vote_average.toFixed(1)}</span>`;
        const rating2 = m2 ? `<span class="badge badge-rating px-2 py-1"><i class="bi bi-star-fill text-warning me-1"></i>${m2.vote_average.toFixed(1)}</span>` : "";

        const runtime1 = m1.runtime ? `${m1.runtime} min` : "N/A";
        const runtime2 = m2 ? (m2.runtime ? `${m2.runtime} min` : "N/A") : "";

        const budget1 = m1.budget ? `$${m1.budget.toLocaleString()}` : "N/A";
        const budget2 = m2 ? (m2.budget ? `$${m2.budget.toLocaleString()}` : "N/A") : "";

        const revenue1 = m1.revenue ? `$${m1.revenue.toLocaleString()}` : "N/A";
        const revenue2 = m2 ? (m2.revenue ? `$${m2.revenue.toLocaleString()}` : "N/A") : "";

        const genres1 = m1.genres ? m1.genres.map(g => g.name).join(", ") : "N/A";
        const genres2 = m2 ? (m2.genres ? m2.genres.map(g => g.name).join(", ") : "N/A") : "";

        const lang1 = m1.original_language ? m1.original_language.toUpperCase() : "N/A";
        const lang2 = m2 ? (m2.original_language ? m2.original_language.toUpperCase() : "N/A") : "";

        const pop1 = m1.popularity ? m1.popularity.toFixed(0) : "0";
        const pop2 = m2 ? (m2.popularity ? m2.popularity.toFixed(0) : "0") : "";

        const release1 = m1.release_date || m1.first_air_date || "N/A";
        const release2 = m2 ? (m2.release_date || m2.first_air_date || "N/A") : "";

        let tableRows = "";
        tableRows += buildRow("Poster", poster1, poster2);
        tableRows += buildRow("IMDb Rating", rating1, rating2);
        tableRows += buildRow("Runtime", runtime1, runtime2);
        tableRows += buildRow("Release Date", release1, release2);
        tableRows += buildRow("Budget", budget1, budget2);
        tableRows += buildRow("Revenue", revenue1, revenue2);
        tableRows += buildRow("Genres", genres1, genres2);
        tableRows += buildRow("Language", lang1, lang2);
        tableRows += buildRow("Popularity Index", pop1, pop2);

        $("#compareTableBody").html(tableRows);
    }

    // --- Recent Searches History ---
    function saveRecentSearch(query) {
        if (!query || query.trim() === "") return;
        query = query.trim();

        recentSearches = recentSearches.filter(item => item.toLowerCase() !== query.toLowerCase());
        recentSearches.unshift(query);
        recentSearches = recentSearches.slice(0, 5);

        localStorage.setItem("recent_searches", JSON.stringify(recentSearches));
        renderRecentSearches();
    }

    function renderRecentSearches() {
        $recentSearchesList.empty();

        if (recentSearches.length === 0) {
            $recentSearchesContainer.addClass("d-none");
        } else {
            recentSearches.forEach(query => {
                $recentSearchesList.append(`
                    <span class="badge rounded-pill bg-glass tag-badge px-3 py-2 text-white" data-query="${query}">
                        ${query}
                    </span>
                `);
            });
            $recentSearchesContainer.removeClass("d-none");
        }
    }

    // --- Web Speech API (Voice Search) ---
    function setupVoiceSearch() {
        if (!recognition) {
            $voiceSearchBtn.addClass("d-none");
            return;
        }

        $voiceSearchBtn.on("click", function (e) {
            e.preventDefault();
            $dictatedText.text('"Listening..."');
            $voiceSearchModal.show();
            recognition.start();
        });

        $("#btnVoiceCancel").on("click", function () {
            recognition.stop();
            $voiceSearchModal.hide();
        });

        recognition.onresult = function (event) {
            const speechToText = event.results[0][0].transcript;
            $dictatedText.text(`"${speechToText}"`);
            
            setTimeout(() => {
                $voiceSearchModal.hide();
                $searchInput.val(speechToText);
                $clearSearchBtn.removeClass("d-none");
                executeSearchQuery(speechToText, true);
            }, 800);
        };

        recognition.onerror = function () {
            recognition.stop();
            $voiceSearchModal.hide();
            showToast("Voice recognition failed. Please try again.", "error");
        };

        recognition.onspeechend = function () {
            recognition.stop();
        };
    }

    // --- Event Listeners binding ---
    function setupEventListeners() {
        // Theme switch change
        $themeCheckbox.on("change", function () {
            const theme = $(this).is(":checked") ? "dark" : "light";
            setTheme(theme);
        });

        // Search submit
        $searchForm.on("submit", function (e) {
            e.preventDefault();
            executeSearchQuery($searchInput.val(), true);
        });

        // Autocomplete typing debounced
        $searchInput.on("input", function () {
            const val = $(this).val().trim();
            $clearSearchBtn.toggleClass("d-none", val === "");

            clearTimeout(suggestionsTimeout);
            suggestionsTimeout = setTimeout(() => {
                fetchLiveSuggestions(val);
            }, 300);
        });

        $clearSearchBtn.on("click", function () {
            $searchInput.val("").focus();
            $(this).addClass("d-none");
            $suggestionsContainer.addClass("d-none");
        });

        // Suggestion click
        $(document).on("click", ".suggestion-item", function () {
            const title = $(this).data("title");
            $searchInput.val(title);
            $clearSearchBtn.removeClass("d-none");
            $suggestionsContainer.addClass("d-none");
            
            const id = $(this).data("id");
            const type = $(this).data("type");
            // Set details page route directly
            window.location.hash = `#${type}-${id}`;
        });

        // Clear suggestion box click outside
        $(document).on("click", function (e) {
            if (!$(e.target).closest("#searchForm").length) {
                $suggestionsContainer.addClass("d-none");
            }
        });

        // Click recent searches tags
        $(document).on("click", ".tag-badge", function () {
            const query = $(this).data("query");
            $searchInput.val(query);
            $clearSearchBtn.removeClass("d-none");
            executeSearchQuery(query, true);
        });

        $("#clearSearchHistoryBtn").on("click", function () {
            recentSearches = [];
            localStorage.removeItem("recent_searches");
            renderRecentSearches();
        });

        // Navigation anchors clicks
        $("#navHomeLink").on("click", function (e) {
            e.preventDefault();
            window.location.hash = "#";
        });
        $("#navFavoritesLink").on("click", function (e) {
            e.preventDefault();
            window.location.hash = "#favorites";
        });
        $("#navCompareLink").on("click", function (e) {
            e.preventDefault();
            window.location.hash = "#compare";
        });

        // Details Back button click
        $("#btnBackToPrevious").on("click", function () {
            if (previousView === "search") {
                navigateToView("search");
            } else {
                window.location.hash = "#";
            }
        });

        // Horizontal Tray Carousel Arrow keys
        $(".carousel-arrow").on("click", function () {
            const targetId = $(this).data("target");
            const direction = $(this).hasClass("next-arrow") ? 1 : -1;
            const $tray = $(`#${targetId}`);
            
            $tray.animate({
                scrollLeft: $tray.scrollLeft() + (direction * 400)
            }, 400);
        });

        // Details Page Watch Trailer click
        $("#detailPlayTrailerBtn").on("click", function () {
            const key = $(this).data("key");
            if (key) {
                $trailerIframe.attr("src", `https://www.youtube.com/embed/${key}?autoplay=1`);
                $trailerModal.show();
            } else {
                showToast("No YouTube trailer video found for this title.", "error");
            }
        });

        // Close trailer modal stops video
        $("#btnTrailerClose, #trailerModal").on("hidden.bs.modal", function () {
            $trailerIframe.attr("src", ""); // kills video
        });

        // Favorite Heart click delegates
        $(document).on("click", ".fav-btn-overlay", function (e) {
            e.preventDefault();
            e.stopPropagation();
            const id = $(this).data("id");
            const type = $(this).data("type") || "movie";
            toggleFavorite(id, type);
        });

        $("#detailFavBtn").on("click", function () {
            const id = $(this).attr("data-id");
            const type = $(this).attr("data-type");
            toggleFavorite(id, type);
        });

        $("#clearAllFavoritesBtn").on("click", function () {
            if (confirm("Are you sure you want to clear your favorite movies?")) {
                favorites = [];
                localStorage.removeItem("favorite_movies");
                updateCounters();
                renderFavorites();
                showToast("Favorites list cleared.");
            }
        });

        // Compare drawer action click delegates
        $(document).on("click", ".compare-btn-overlay", function (e) {
            e.preventDefault();
            e.stopPropagation();
            const id = $(this).data("id");
            const type = $(this).data("type") || "movie";
            toggleComparisonList(id, type);
        });

        $("#detailCompareBtn").on("click", function () {
            const id = $(this).attr("data-id");
            const type = $(this).attr("data-type");
            toggleComparisonList(id, type);
        });

        $("#btnClearComparison").on("click", function () {
            compareList = [];
            localStorage.removeItem("compare_movies");
            $(".compare-btn-overlay").removeClass("active");
            updateCounters();
            renderComparisonTable();
            showToast("Comparison list cleared.");
        });

        // Advanced Filter sidebar event bindings
        $("#filterMediaType, #filterGenre, #filterYear, #filterLanguage, #filterSort").on("change", function () {
            executeFilterQuery();
        });

        $("#filterRating").on("input", function () {
            const val = $(this).val();
            $("#ratingVal").text(`${val}+`);
        });
        
        $("#filterRating").on("change", function () {
            executeFilterQuery();
        });

        $("#btnResetFilters").on("click", function () {
            $("#filterMediaType").val("movie");
            $("#filterGenre").val("");
            $("#filterYear").val("");
            $("#filterLanguage").val("");
            $("#filterRating").val(0);
            $("#ratingVal").text("0+");
            $("#filterSort").val("popularity.desc");
            executeFilterQuery();
        });

        // Detail Page details click
        $(document).on("click", ".view-details-trigger", function (e) {
            e.preventDefault();
            e.stopPropagation();
            const id = $(this).data("id");
            const type = $(this).data("type") || "movie";
            window.location.hash = `#${type}-${id}`;
        });

        // Click anywhere on card opens details
        $(document).on("click", ".card-hover-effect", function (e) {
            // Stop propagation/details redirection if clicked on overlays (favorites heart or compare buttons)
            if ($(e.target).closest(".fav-btn-overlay, .compare-btn-overlay").length) {
                return;
            }

            const $cardCol = $(this).closest(".movie-card-col");
            const id = $cardCol.data("id");
            const type = $cardCol.data("type") || "movie";
            window.location.hash = `#${type}-${id}`;
        });

        // Hover Trailer Previews Event Handlers
        $(document).on("mouseenter", ".card-hover-effect", function () {
            const $card = $(this);
            const $cardCol = $card.closest(".movie-card-col");
            const id = $cardCol.data("id");
            const type = $cardCol.data("type") || "movie";
            const $trailerContainer = $card.find(".hover-trailer-container");

            // Reset any pending timers
            clearTimeout(hoverTrailerTimeout);

            // Set a delay of 800ms to ensure the hover is intentional
            hoverTrailerTimeout = setTimeout(function () {
                const cachedKey = $card.attr("data-trailer-key");

                if (cachedKey === "none") {
                    return;
                }

                if (cachedKey) {
                    playHoverTrailer($trailerContainer, cachedKey);
                } else {
                    // Fetch trailer from TMDB API
                    const videosUrl = `${TMDB_BASE_URL}/${type}/${id}/videos?api_key=${API_KEY}`;
                    $.ajax({
                        url: videosUrl,
                        method: "GET",
                        success: function (data) {
                            let trailerKey = null;
                            if (data.results && data.results.length > 0) {
                                // Find YouTube trailer
                                const trailer = data.results.find(v => v.site === "YouTube" && v.type === "Trailer");
                                if (trailer) {
                                    trailerKey = trailer.key;
                                } else {
                                    // Fallback to first video if no type="Trailer"
                                    const firstYoutube = data.results.find(v => v.site === "YouTube");
                                    if (firstYoutube) trailerKey = firstYoutube.key;
                                }
                            }

                            if (trailerKey) {
                                $card.attr("data-trailer-key", trailerKey);
                                // If user is still hovering on this card
                                if ($card.is(":hover")) {
                                    playHoverTrailer($trailerContainer, trailerKey);
                                }
                            } else {
                                $card.attr("data-trailer-key", "none");
                            }
                        },
                        error: function () {
                            $card.attr("data-trailer-key", "none");
                        }
                    });
                }
            }, 800);
        });

        $(document).on("mouseleave", ".card-hover-effect", function () {
            clearTimeout(hoverTrailerTimeout);
            const $card = $(this);
            const $trailerContainer = $card.find(".hover-trailer-container");
            
            // Clean up and stop video playback
            $trailerContainer.removeClass("show").empty();
        });

        function playHoverTrailer($container, key) {
            $container.empty();
            const iframeHTML = `
                <iframe 
                    src="https://www.youtube.com/embed/${key}?autoplay=1&mute=1&controls=0&modestbranding=1&rel=0&iv_load_policy=3&showinfo=0&fs=0&disablekb=1&playsinline=1" 
                    frameborder="0" 
                    allow="autoplay; encrypted-media" 
                    allowfullscreen>
                </iframe>
            `;
            $container.append(iframeHTML).addClass("show");
        }

        // Share button copy clipboards
        $("#detailShareBtn").on("click", function () {
            const title = $(this).attr("data-title");
            const url = window.location.href;
            
            navigator.clipboard.writeText(url).then(() => {
                showToast(`Copied share link for "${title}" to clipboard!`, "success");
            }).catch(() => {
                showToast("Failed to copy link.", "error");
            });
        });

        // Global hotkey: Ctrl + K focuses search bar
        $(document).on("keydown", function (e) {
            if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
                e.preventDefault();
                $searchInput.focus();
                $("html, body").animate({ scrollTop: 0 }, 300);
            }
        });

        // Infinite Scroll listener
        $(window).on("scroll", function () {
            // Scroll to Top visibility
            if ($(window).scrollTop() > 300) {
                $btnBackToTop.addClass("show");
            } else {
                $btnBackToTop.removeClass("show");
            }

            // Infinite Scroll on Search View
            if (currentActiveView === "search" && !isLoadingResults && searchPage < totalSearchPages) {
                const scrollHeight = $(document).height();
                const scrollPosition = $(window).height() + $(window).scrollTop();
                
                if (scrollHeight - scrollPosition < 200) {
                    searchPage++;
                    isLoadingResults = true;
                    $("#infiniteLoader").removeClass("d-none");
                    
                    const mediaType = $("#filterMediaType").val();
                    const genre = $("#filterGenre").val();
                    const year = $("#filterYear").val();
                    const lang = $("#filterLanguage").val();
                    const rating = $("#filterRating").val();
                    const sort = $("#filterSort").val();
                    
                    let loadUrl = "";
                    if (currentQuery !== "") {
                        loadUrl = `${TMDB_BASE_URL}/search/multi?api_key=${API_KEY}&query=${encodeURIComponent(currentQuery)}&page=${searchPage}`;
                    } else {
                        loadUrl = `${TMDB_BASE_URL}/discover/${mediaType}?api_key=${API_KEY}&vote_average.gte=${rating}&sort_by=${sort}&page=${searchPage}`;
                        if (genre) loadUrl += `&with_genres=${genre}`;
                        if (year) {
                            if (mediaType === "movie") loadUrl += `&primary_release_year=${year}`;
                            else loadUrl += `&first_air_date_year=${year}`;
                        }
                        if (lang) loadUrl += `&with_original_language=${lang}`;
                    }

                    $.ajax({
                        url: loadUrl,
                        method: "GET",
                        success: function (response) {
                            $("#infiniteLoader").addClass("d-none");
                            isLoadingResults = false;
                            
                            if (response.results) {
                                const filtered = response.results.filter(item => item.media_type === "movie" || item.media_type === "tv" || !item.media_type);
                                filtered.forEach(item => {
                                    $("#searchResultsGrid").append(createMovieCardHTML(item, item.media_type || mediaType));
                                });
                            }
                        },
                        error: function () {
                            $("#infiniteLoader").addClass("d-none");
                            isLoadingResults = false;
                        }
                    });
                }
            }
        });

        $btnBackToTop.on("click", function () {
            $("html, body").animate({ scrollTop: 0 }, 500);
        });

        // Initialize voice search Speech settings
        setupVoiceSearch();
    }

    // Start Up App
    init();
});
