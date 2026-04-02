const MAPS = ["Perimeter", "Dire Marsh", "Outpost", "Cryo Archive"];

// Rarity color mappings matching CSS variables
const RARITY_COLORS = {
    "Standard": "var(--rarity-standard)",
    "Enhanced": "var(--rarity-enhanced)",
    "Deluxe": "var(--rarity-deluxe)",
    "Superior": "var(--rarity-superior)",
    "Prestige": "var(--rarity-prestige)"
};

let allSalvage = [];
let trackedItems = [];

function getLocationForMap(sourceStr, targetMap) {
    if (!sourceStr) return { specificZones: null, globalSources: null };
    
    let specificZones = null;
    const regex = new RegExp(targetMap + "\\s*\\((.*?)\\)", "i");
    const match = sourceStr.match(regex);
    if (match && match[1]) {
        specificZones = match[1];
    }
    
    let currentPart = "";
    let parenDepth = 0;
    let parts = [];
    for(let i=0; i<sourceStr.length; i++) {
        const c = sourceStr[i];
        if (c === '(') parenDepth++;
        if (c === ')') parenDepth--;
        if (c === ',' && parenDepth === 0) {
            parts.push(currentPart.trim());
            currentPart = "";
        } else {
            currentPart += c;
        }
    }
    if (currentPart) parts.push(currentPart.trim());
    
    let globalParts = [];
    parts.forEach(p => {
        const hasMap = MAPS.some(m => p.toLowerCase().includes(m.toLowerCase()));
        if (!hasMap) {
            globalParts.push(p);
        }
    });
    
    return {
        specificZones: specificZones,
        globalSources: globalParts.length > 0 ? globalParts.join(', ') : null
    };
}

// DOM Elements
const searchInput = document.getElementById("searchInput");
const searchResultsContainer = document.getElementById("searchResults");
const zonesContainer = document.getElementById("zonesContainer");
const totalItemsCount = document.getElementById("totalItemsCount");

// Initialize application on DOM content loaded
document.addEventListener("DOMContentLoaded", () => {
    init();
    
    // Video Loading Screen Logic
    const loadingScreen = document.getElementById("loadingScreen");
    const loadingVideo = document.getElementById("loadingVideo");
    const appContainer = document.getElementById("appContainer");
    
    function hideLoadingScreen() {
        if (!loadingScreen.classList.contains("hidden")) {
            loadingScreen.classList.add("hidden");
            appContainer.classList.remove("hidden-app");
            // Remove video from memory after it fades out
            setTimeout(() => { loadingVideo.remove(); }, 1000);
        }
    }

    if (loadingVideo) {
        // Hide when video naturally finishes
        loadingVideo.addEventListener("ended", hideLoadingScreen);
        
        // Failsafe 1: If user clicks the loading screen
        loadingScreen.addEventListener("click", hideLoadingScreen);
        
        // Failsafe 2: Video error
        loadingVideo.addEventListener("error", hideLoadingScreen);
        
        // Failsafe 3: Maximum 5 seconds timeout fallback
        setTimeout(hideLoadingScreen, 6000);
    } else {
        hideLoadingScreen();
    }
});

async function init() {
    try {
        const response = await fetch("marathon_salvage.json");
        if (!response.ok) throw new Error("Failed to fetch JSON");
        allSalvage = await response.json();
        
        const saved = localStorage.getItem('marathon_salvage_tracked');
        if (saved) {
            try {
                const namesList = JSON.parse(saved);
                trackedItems = allSalvage.filter(item => namesList.includes(item["Salvage Name"]));
            } catch (e) {
                console.error("Failed to parse saved items", e);
            }
        }
        
        setupSearch();
        renderSearchResults(allSalvage);
        renderZones();
    } catch (error) {
        console.error("Failed to load salvage data:", error);
        zonesContainer.innerHTML = `<div class="tracker-empty" style="grid-column: 1 / -1;">
            <h3>Data Load Error</h3>
            <p>Could not load marathon_salvage.json data.</p>
        </div>`;
    }
}

function saveTrackedItems() {
    const namesList = trackedItems.map(item => item["Salvage Name"]);
    localStorage.setItem('marathon_salvage_tracked', JSON.stringify(namesList));
}

// Setup search input listeners
function setupSearch() {
    searchInput.addEventListener("input", (e) => {
        const query = e.target.value.toLowerCase().trim();
        if (!query) {
            renderSearchResults(allSalvage);
            return;
        }
        
        const filtered = allSalvage.filter(item => 
            (item["Salvage Name"] && item["Salvage Name"].toLowerCase().includes(query)) ||
            (item["Faction"] && item["Faction"].toLowerCase().includes(query)) ||
            (item["Rarity"] && item["Rarity"].toLowerCase().includes(query))
        );
        renderSearchResults(filtered);
    });
}

// Render search results list
function renderSearchResults(items) {
    searchResultsContainer.innerHTML = "";
    
    if (items.length === 0) {
        searchResultsContainer.innerHTML = `<div style="padding: 12px; color: var(--text-secondary); text-align: center; font-size: 0.9rem;">No salvage found.</div>`;
        return;
    }

    items.forEach(item => {
        const isTracked = trackedItems.some(t => t["Salvage Name"] === item["Salvage Name"]);
        const el = document.createElement("div");
        el.className = `result-item ${isTracked ? 'added' : ''}`;
        
        const color = RARITY_COLORS[item.Rarity] || "#fff";
        
        el.innerHTML = `
            <div class="item-details">
                <div class="item-name">${item["Salvage Name"]}</div>
                <div class="item-faction">${item.Faction || 'Unknown Faction'}</div>
            </div>
            <div class="rarity-dot" style="color: ${color}; background-color: ${color};"></div>
        `;
        
        el.addEventListener("click", () => {
            if (!isTracked) {
                addTrackedItem(item);
                // Quickly re-render just the item visual without rebuilding whole list
                el.classList.add("added");
            }
        });
        
        searchResultsContainer.appendChild(el);
    });
}

// Add an item to tracked items
function addTrackedItem(item) {
    if (!trackedItems.find(t => t["Salvage Name"] === item["Salvage Name"])) {
        trackedItems.push(item);
        saveTrackedItems();
        renderZones();
        
        // If search isn't active, refresh the standard view to show 'added' state
        if (!searchInput.value) {
           renderSearchResults(allSalvage); 
        } else {
            // Trigger input event to re-filter and re-render the 'added' states
            searchInput.dispatchEvent(new Event('input'));
        }
    }
}

// Remove an item from tracked items
function removeTrackedItem(itemName) {
    trackedItems = trackedItems.filter(item => item["Salvage Name"] !== itemName);
    saveTrackedItems();
    renderZones();
    
    // Refresh search results to restore un-added state
    if (!searchInput.value) {
       renderSearchResults(allSalvage); 
    } else {
        searchInput.dispatchEvent(new Event('input'));
    }
}

// Calculate hits and render zones
function renderZones() {
    totalItemsCount.textContent = `${trackedItems.length} Item${trackedItems.length !== 1 ? 's' : ''} Tracked`;

    if (trackedItems.length === 0) {
        zonesContainer.innerHTML = `
            <div class="tracker-empty" style="grid-column: 1 / -1;">
                <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="var(--text-secondary)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom: 16px; opacity: 0.5;">
                    <circle cx="11" cy="11" r="8"></circle>
                    <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                </svg>
                <h3>No items tracked</h3>
                <p>Search and click items on the left to start finding the best farming zones.</p>
            </div>
        `;
        return;
    }

    // Evaluate maps against trackedItems
    const mapStats = MAPS.map(mapName => {
        const hits = trackedItems.filter(item => {
            const sourceStr = item.Source ? item.Source.toLowerCase() : "";
            return sourceStr.includes(mapName.toLowerCase());
        });
        return {
            name: mapName,
            hits: hits,
            count: hits.length
        };
    });

    // Sort maps by count descending
    mapStats.sort((a, b) => b.count - a.count);

    zonesContainer.innerHTML = "";
    
    mapStats.forEach(stat => {
        if (stat.count === 0) return; // Only show zone if there are items tracked

        const card = document.createElement("div");
        card.className = "zone-card";
        
        const header = document.createElement("div");
        header.className = "zone-header";
        header.innerHTML = `
            <h3>${stat.name}</h3>
            <span class="zone-count">${stat.count} items</span>
        `;
        
        const list = document.createElement("div");
        list.className = "tracked-items-list";
        
        stat.hits.forEach(item => {
            const el = document.createElement("div");
            el.className = "tracked-item";
            
            const color = RARITY_COLORS[item.Rarity] || "#fff";
            el.style.borderColor = color;
            el.style.color = color;
            
            const locationData = getLocationForMap(item.Source, stat.name);
            
            let htmlSpans = [];
            if (locationData.specificZones) {
                htmlSpans.push(`<span style="color: ${color}; font-size: 0.85rem; font-weight: 500;">${locationData.specificZones}</span>`);
            }
            if (locationData.globalSources) {
                htmlSpans.push(`<span style="flex-basis: 100%;">${locationData.globalSources}</span>`);
            }
            
            let locationHtml = htmlSpans.length > 0 ? htmlSpans.join('<br>') : "<span>Any Sector</span>";
            
            el.innerHTML = `
                <div style="display: flex; align-items: center; gap: 8px;">
                    <span class="rarity-dot" style="background-color:${color}; box-shadow:none; width:8px; height:8px; margin:0; flex-shrink: 0;"></span>
                    <span style="font-weight: 700; font-size: 1.05rem;">${item["Salvage Name"]}</span>
                </div>
                <div style="font-size: 0.75rem; color: var(--text-secondary); margin-top: 6px; padding-left: 16px; line-height: 1.4; display: flex; flex-wrap: wrap; gap: 4px;">
                    ${locationHtml}
                </div>
            `;
            
            // Clicking removing item completely
            el.addEventListener("click", () => {
                removeTrackedItem(item["Salvage Name"]);
            });
            
            list.appendChild(el);
        });
        
        card.appendChild(header);
        card.appendChild(list);
        zonesContainer.appendChild(card);
    });
}

import { initCursor } from './smoothCursor.js';
initCursor();

// Custom scrollbar for results container so cursor tracks during drag
function initCustomScrollbar() {
    const container = document.getElementById('searchResults');
    const thumb = document.getElementById('scrollbarThumb');
    const scrollbar = document.getElementById('customScrollbar');

    function updateThumb() {
        const ratio = container.clientHeight / container.scrollHeight;
        if (ratio >= 1) { scrollbar.style.opacity = '0'; return; }
        scrollbar.style.opacity = '1';
        const trackHeight = scrollbar.clientHeight;
        const thumbHeight = Math.max(ratio * trackHeight, 30);
        const thumbTop = (container.scrollTop / container.scrollHeight) * trackHeight;
        thumb.style.height = thumbHeight + 'px';
        thumb.style.top = thumbTop + 'px';
    }

    container.addEventListener('scroll', updateThumb);
    new ResizeObserver(updateThumb).observe(container);

    let isDragging = false, startY = 0, startScrollTop = 0;

    thumb.addEventListener('mousedown', (e) => {
        isDragging = true;
        startY = e.clientY;
        startScrollTop = container.scrollTop;
        e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        const delta = e.clientY - startY;
        const ratio = container.scrollHeight / container.clientHeight;
        container.scrollTop = startScrollTop + delta * ratio;
    });

    document.addEventListener('mouseup', () => { isDragging = false; });

    updateThumb();
}

document.addEventListener('DOMContentLoaded', initCustomScrollbar);
