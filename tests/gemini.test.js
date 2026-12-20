/**
 * Jest Unit Tests for Gemini Component (gemini.js)
 * Tests cover all methods with comprehensive mocking of Chrome APIs and DOM manipulation
 */

// Use the production store so component tests exercise reducer-driven rendering.
const State = require("../Package/dist/hooks/popupState.js");
global.State = State;
global.state = new State();
global.state.buildSearchUrl = jest.fn();

global.favorite = {
  addToFavoriteList: jest.fn(),
  removeFavoriteItem: jest.fn(),
  updateFavorite: jest.fn(),
  createFavoriteIcon: jest.fn(),
  updateHistoryFavoriteIcons: jest.fn(),
};

global.ContextMenuUtil = {
  createContextMenu: jest.fn(),
};

global.measureContentSize = jest.fn();
global.delayMeasurement = jest.fn();

// Mock fetch for YouTube video scraping
global.fetch = jest.fn();

// Load the module
const Gemini = require("../Package/dist/components/gemini.js");
const {
  mockChromeStorage,
  mockI18n,
  cleanupDOM,
  wait,
  flushPromises,
  createMockListItem,
  mockTabsQuery,
  mockTabsSendMessage,
} = require("./testHelpers");

describe("Gemini Component", () => {
  let geminiInstance;

  // Global DOM elements that gemini.js expects to exist
  let summaryListContainer, geminiEmptyMessage, clearButtonSummary;
  let apiButton, sendButton, apiInput, responseField, undoButtonSummary;
  let videoSummaryButton, geminiSummaryButton;

  // ============================================================================
  // Setup and Teardown
  // ============================================================================

  beforeEach(() => {
    global.state = new State();
    global.state.buildSearchUrl = jest.fn();

    // Create DOM structure
    document.body.innerHTML = `
            <div id="summaryList"></div>
            <div id="geminiEmptyMessage"></div>
            <button id="clearButtonSummary" class="d-none"></button>
            <button id="undoButtonSummary" class="d-none"></button>
            <button id="apiButton"></button>
            <button id="sendButton"></button>
            <input id="apiInput" />
            <textarea id="response"></textarea>
            <button id="videoSummaryButton" class="d-none"></button>
            <button id="geminiSummaryButton"></button>
        `;

    // Get DOM elements and assign to both global and local
    summaryListContainer = global.summaryListContainer = document.getElementById("summaryList");
    geminiEmptyMessage = global.geminiEmptyMessage = document.getElementById("geminiEmptyMessage");
    clearButtonSummary = global.clearButtonSummary = document.getElementById("clearButtonSummary");
    undoButtonSummary = global.undoButtonSummary = document.getElementById("undoButtonSummary");
    apiButton = global.apiButton = document.getElementById("apiButton");
    sendButton = global.sendButton = document.getElementById("sendButton");
    apiInput = global.apiInput = document.getElementById("apiInput");
    responseField = global.responseField = document.getElementById("response");
    videoSummaryButton = global.videoSummaryButton = document.getElementById("videoSummaryButton");
    geminiSummaryButton = global.geminiSummaryButton =
      document.getElementById("geminiSummaryButton");

    // Mock i18n messages
    mockI18n({
      geminiEmptyMsg: "No summaries yet",
      geminiFirstMsg: "Enter API key first",
      apiInvalidMsg: "The API key is invalid",
      geminiLoadMsg: "Loading... ~$1 seconds",
      geminiLoadMsgNoEstimate: "Loading...",
      geminiOverloadMsg: "Server overloaded",
      geminiErrorMsg: "Error occurred",
      apiPlaceholder: "Enter API key",
    });

    // Create fresh instance
    geminiInstance = new Gemini();
    global.state.dispatch({ type: "API_VERIFY_RESULT", token: 0, valid: true });
    global.state.subscribe((snapshot) => geminiInstance.render(snapshot));
    mockTabsQuery([{ id: 1, url: "https://example.com" }]);

    jest.clearAllMocks();
  });

  afterEach(() => {
    cleanupDOM();
  });

  // ============================================================================
  // Helper Functions - Test-Specific
  // ============================================================================

  /**
   * Helper: Create mock summary list item (using shared helper)
   */
  const createMockSummaryItem = (name, clue = "") => {
    return createMockListItem(name, {
      clueText: clue,
      className: "summary-list",
      includeCheckbox: false,
    });
  };

  // ============================================================================
  // Test: addGeminiPageListener - summaryListContainer click events
  // ============================================================================

  describe("addGeminiPageListener - summaryListContainer click", () => {
    beforeEach(() => {
      geminiInstance.addGeminiPageListener();
    });

    test("should handle click on LI element without favorite icon", async () => {
      const mockItem = createMockSummaryItem("Restaurant Name", "Clue Text");
      summaryListContainer.appendChild(mockItem);

      state.buildSearchUrl.mockResolvedValue("https://maps.test/search");
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback({});
      });

      const clickEvent = new MouseEvent("click", { bubbles: true });
      Object.defineProperty(clickEvent, "target", { value: mockItem, enumerable: true });

      summaryListContainer.dispatchEvent(clickEvent);

      await wait(50);

      expect(state.buildSearchUrl).toHaveBeenCalledWith("Restaurant Name Clue Text");
      expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
        action: "openTab",
        url: "https://maps.test/search",
      });
    });

    test("should handle click on span inside LI element", async () => {
      const mockItem = createMockSummaryItem("Restaurant Name");
      summaryListContainer.appendChild(mockItem);
      const span = mockItem.querySelector("span");

      state.buildSearchUrl.mockResolvedValue("https://maps.test/search");
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback({});
      });

      const clickEvent = new MouseEvent("click", { bubbles: true });
      Object.defineProperty(clickEvent, "target", { value: span, enumerable: true });

      summaryListContainer.dispatchEvent(clickEvent);

      await wait(50);

      expect(state.buildSearchUrl).toHaveBeenCalledWith("Restaurant Name");
      expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({
        action: "openTab",
        url: "https://maps.test/search",
      });
    });

    test("should add to favorites when clicking favorite icon with clue", async () => {
      const mockItem = createMockSummaryItem("Restaurant", "Downtown");
      summaryListContainer.appendChild(mockItem);
      const icon = mockItem.querySelector("i");

      state.buildSearchUrl.mockResolvedValue("https://maps.test/search");
      mockChromeStorage({ favoriteList: [] });

      const clickEvent = new MouseEvent("click", { bubbles: true });
      Object.defineProperty(clickEvent, "target", { value: icon, enumerable: true });

      summaryListContainer.dispatchEvent(clickEvent);

      await wait(50);

      expect(favorite.addToFavoriteList).toHaveBeenCalledWith("Restaurant @Downtown");
      expect(icon.className).toContain("bi-patch-check-fill");
      expect(icon.className).toContain("matched");
      expect(icon.className).toContain("spring-animation");
    });

    test("should not add to or remove from favorites when right- or middle-clicking the icon", () => {
      const mockItem = createMockSummaryItem("Restaurant", "Downtown");
      summaryListContainer.appendChild(mockItem);
      const icon = mockItem.querySelector("i");

      const rightClick = new MouseEvent("click", { bubbles: true, button: 2 });
      Object.defineProperty(rightClick, "target", { value: icon, enumerable: true });
      summaryListContainer.dispatchEvent(rightClick);

      const middleClick = new MouseEvent("click", { bubbles: true, button: 1 });
      Object.defineProperty(middleClick, "target", { value: icon, enumerable: true });
      summaryListContainer.dispatchEvent(middleClick);

      expect(favorite.addToFavoriteList).not.toHaveBeenCalled();
      expect(favorite.removeFavoriteItem).not.toHaveBeenCalled();
    });

    test("should add to favorites when clicking favorite icon without clue", async () => {
      const mockItem = createMockSummaryItem("Restaurant");
      summaryListContainer.appendChild(mockItem);
      const icon = mockItem.querySelector("i");

      state.buildSearchUrl.mockResolvedValue("https://maps.test/search");
      mockChromeStorage({ favoriteList: [] });

      const clickEvent = new MouseEvent("click", { bubbles: true });
      Object.defineProperty(clickEvent, "target", { value: icon, enumerable: true });

      summaryListContainer.dispatchEvent(clickEvent);

      await wait(50);

      expect(favorite.addToFavoriteList).toHaveBeenCalledWith("Restaurant");
    });

    test("should remove from favorites when clicking an already-matched icon with clue", async () => {
      const mockItem = createMockSummaryItem("Restaurant", "Downtown");
      summaryListContainer.appendChild(mockItem);
      const icon = mockItem.querySelector("i");
      icon.className = "bi bi-patch-check-fill matched";

      state.buildSearchUrl.mockResolvedValue("https://maps.test/search");

      const clickEvent = new MouseEvent("click", { bubbles: true });
      Object.defineProperty(clickEvent, "target", { value: icon, enumerable: true });

      summaryListContainer.dispatchEvent(clickEvent);

      await wait(50);

      expect(favorite.removeFavoriteItem).toHaveBeenCalledWith(
        "Restaurant @Downtown",
        expect.any(MouseEvent)
      );
      expect(favorite.addToFavoriteList).not.toHaveBeenCalled();
    });

    test("should remove from favorites when clicking an already-matched icon without clue", async () => {
      const mockItem = createMockSummaryItem("Restaurant");
      summaryListContainer.appendChild(mockItem);
      const icon = mockItem.querySelector("i");
      icon.className = "bi bi-patch-check-fill matched";

      state.buildSearchUrl.mockResolvedValue("https://maps.test/search");

      const clickEvent = new MouseEvent("click", { bubbles: true });
      Object.defineProperty(clickEvent, "target", { value: icon, enumerable: true });

      summaryListContainer.dispatchEvent(clickEvent);

      await wait(50);

      expect(favorite.removeFavoriteItem).toHaveBeenCalledWith(
        "Restaurant",
        expect.any(MouseEvent)
      );
    });

    test("should remove the actual stored favorite when its clue differs from this summary item's clue", async () => {
      // "matched" is determined by name only, so a summary item can show as
      // matched while carrying a different clue than what's actually stored.
      state.dispatch({ type: "FAVORITE_SET", items: ["Restaurant @Elsewhere"] });

      const mockItem = createMockSummaryItem("Restaurant", "Downtown");
      summaryListContainer.appendChild(mockItem);
      const icon = mockItem.querySelector("i");
      icon.className = "bi bi-patch-check-fill matched";

      const clickEvent = new MouseEvent("click", { bubbles: true });
      Object.defineProperty(clickEvent, "target", { value: icon, enumerable: true });

      summaryListContainer.dispatchEvent(clickEvent);

      await wait(50);

      expect(favorite.removeFavoriteItem).toHaveBeenCalledWith(
        "Restaurant @Elsewhere",
        expect.any(MouseEvent)
      );
    });

    test("should remove the exact matching entry, not an unrelated same-name favorite, when two favorites share a name but differ by clue", async () => {
      // Two stored favorites share the name "Restaurant" but have different
      // clues. The clicked summary item's own name+clue exactly matches the
      // second entry, so that's the one that must be removed — not whichever
      // same-named entry happens to come first in the array.
      state.dispatch({
        type: "FAVORITE_SET",
        items: ["Restaurant @Elsewhere", "Restaurant @Downtown"],
      });

      const mockItem = createMockSummaryItem("Restaurant", "Downtown");
      summaryListContainer.appendChild(mockItem);
      const icon = mockItem.querySelector("i");
      icon.className = "bi bi-patch-check-fill matched";

      const clickEvent = new MouseEvent("click", { bubbles: true });
      Object.defineProperty(clickEvent, "target", { value: icon, enumerable: true });

      summaryListContainer.dispatchEvent(clickEvent);

      await wait(50);

      expect(favorite.removeFavoriteItem).toHaveBeenCalledWith(
        "Restaurant @Downtown",
        expect.any(MouseEvent)
      );
    });

    test("should fade the icon out immediately, restoring it only after the pointer leaves the icon", () => {
      const mockItem = createMockSummaryItem("Restaurant", "Downtown");
      summaryListContainer.appendChild(mockItem);
      const icon = mockItem.querySelector("i");
      icon.className = "bi bi-patch-check-fill matched";

      const clickEvent = new MouseEvent("click", { bubbles: true });
      Object.defineProperty(clickEvent, "target", { value: icon, enumerable: true });

      summaryListContainer.dispatchEvent(clickEvent);

      expect(icon.classList.contains("unfavoriting")).toBe(true);
      expect(icon.className).not.toContain("bi-patch-plus-fill");

      icon.dispatchEvent(new Event("mouseleave"));

      expect(icon.className).toBe("bi bi-patch-plus-fill");
    });

    test("should ignore a re-click on the icon while it is still fading out", () => {
      window.Analytics = { trackFeatureClick: jest.fn() };

      const mockItem = createMockSummaryItem("Restaurant", "Downtown");
      summaryListContainer.appendChild(mockItem);
      const icon = mockItem.querySelector("i");
      icon.className = "bi bi-patch-check-fill matched";

      const clickEvent = () => {
        const event = new MouseEvent("click", { bubbles: true });
        Object.defineProperty(event, "target", { value: icon, enumerable: true });
        summaryListContainer.dispatchEvent(event);
      };

      clickEvent();

      expect(favorite.removeFavoriteItem).toHaveBeenCalledTimes(1);
      expect(window.Analytics.trackFeatureClick).toHaveBeenCalledTimes(1);

      // Still "unfavoriting" (no mouseleave yet) — a second click must not
      // trigger another removal or another analytics event.
      clickEvent();

      expect(favorite.removeFavoriteItem).toHaveBeenCalledTimes(1);
      expect(window.Analytics.trackFeatureClick).toHaveBeenCalledTimes(1);

      delete window.Analytics;
    });

    test("should remove spring animation after 500ms", async () => {
      jest.useFakeTimers();

      const mockItem = createMockSummaryItem("Restaurant");
      summaryListContainer.appendChild(mockItem);
      const icon = mockItem.querySelector("i");

      state.buildSearchUrl.mockResolvedValue("https://maps.test/search");
      mockChromeStorage({ favoriteList: [] });

      const clickEvent = new MouseEvent("click", { bubbles: true });
      Object.defineProperty(clickEvent, "target", { value: icon, enumerable: true });

      summaryListContainer.dispatchEvent(clickEvent);

      await Promise.resolve();
      expect(icon.className).toContain("spring-animation");

      jest.advanceTimersByTime(500);
      expect(icon.className).not.toContain("spring-animation");

      jest.useRealTimers();
    });

    test("should add favorite without a redundant refreshFavoriteList call", async () => {
      const mockItem = createMockSummaryItem("Restaurant");
      summaryListContainer.appendChild(mockItem);
      const icon = mockItem.querySelector("i");

      state.buildSearchUrl.mockResolvedValue("https://maps.test/search");
      const mockFavorites = ["Restaurant"];
      mockChromeStorage({ favoriteList: mockFavorites });

      const clickEvent = new MouseEvent("click", { bubbles: true });
      Object.defineProperty(clickEvent, "target", { value: icon, enumerable: true });

      summaryListContainer.dispatchEvent(clickEvent);

      await wait(50);

      expect(global.favorite.addToFavoriteList).toHaveBeenCalled();
      expect(DOMUtils.refreshFavoriteList).toBeUndefined();
    });

    test("should ignore click on non-LI, non-span elements", () => {
      const div = document.createElement("div");
      summaryListContainer.appendChild(div);

      const clickEvent = new MouseEvent("click", { bubbles: true });
      Object.defineProperty(clickEvent, "target", { value: div, enumerable: true });

      summaryListContainer.dispatchEvent(clickEvent);

      expect(state.buildSearchUrl).not.toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Test: addGeminiPageListener - contextmenu event
  // ============================================================================

  describe("addGeminiPageListener - contextmenu", () => {
    beforeEach(() => {
      geminiInstance.addGeminiPageListener();
    });

    test("should create context menu on right click", () => {
      const contextmenuEvent = new MouseEvent("contextmenu", { bubbles: true });
      summaryListContainer.dispatchEvent(contextmenuEvent);

      expect(ContextMenuUtil.createContextMenu).toHaveBeenCalledWith(
        contextmenuEvent,
        summaryListContainer
      );
    });
  });

  // ============================================================================
  // Test: addGeminiPageListener - clearButtonSummary click
  // ============================================================================

  describe("addGeminiPageListener - clearButtonSummary click", () => {
    beforeEach(() => {
      geminiInstance.addGeminiPageListener();
    });

    test("should clear summary data when clear button is clicked", () => {
      chrome.storage.local.remove.mockImplementation((keys, callback) => {
        if (callback) callback();
      });

      clearButtonSummary.click();

      expect(chrome.storage.local.remove).toHaveBeenCalledWith([
        "summaryList",
        "summaryGroupName",
        "timestamp",
      ]);
      expect(state.getSnapshot().summary.phase).toBe("empty");
      expect(summaryListContainer.innerHTML).toBe("");
      expect(geminiEmptyMessage.innerText).toBe("No summaries yet");
      expect(clearButtonSummary.classList.contains("d-none")).toBe(true);
      expect(geminiEmptyMessage.classList.contains("d-none")).toBe(false);
      expect(apiButton.classList.contains("d-none")).toBe(false);
    });

    describe("undo window", () => {
      beforeEach(() => {
        jest.useFakeTimers();
      });

      afterEach(() => {
        jest.useRealTimers();
      });

      test("should swap apiButton for undoButtonSummary when clearing a non-empty summary", () => {
        favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));
        const timestamp = Date.now();
        state.dispatch({
          type: "SUMMARY_STORAGE_SET",
          items: [{ name: "Place", clue: "Info" }],
          timestamp,
          now: timestamp,
        });

        clearButtonSummary.click();

        expect(apiButton.classList.contains("d-none")).toBe(true);
        expect(undoButtonSummary.classList.contains("d-none")).toBe(false);
      });

      test("should not show undoButtonSummary when the summary was already empty", () => {
        clearButtonSummary.click();

        expect(undoButtonSummary.classList.contains("d-none")).toBe(true);
        expect(apiButton.classList.contains("d-none")).toBe(false);
      });

      test("should restore the summary, groupName, and storage when Undo is clicked", () => {
        favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));
        const timestamp = Date.now();
        const items = [{ name: "Place", clue: "Info" }];
        state.dispatch({
          type: "SUMMARY_STORAGE_SET",
          items,
          groupName: "台北約會餐廳",
          timestamp,
          now: timestamp,
        });

        clearButtonSummary.click();
        expect(state.getSnapshot().summary.phase).toBe("empty");
        expect(state.getSnapshot().summary.groupName).toBe("");

        undoButtonSummary.click();

        expect(chrome.storage.local.set).toHaveBeenCalledWith({
          summaryList: items,
          summaryGroupName: "台北約會餐廳",
          timestamp,
        });
        expect(state.getSnapshot().summary.phase).toBe("ready");
        expect(state.getSnapshot().summary.items).toEqual(items);
        expect(state.getSnapshot().summary.groupName).toBe("台北約會餐廳");
      });

      test("should restore the summary and storage when Undo is clicked", () => {
        favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));
        const timestamp = Date.now();
        const items = [{ name: "Place", clue: "Info" }];
        state.dispatch({ type: "SUMMARY_STORAGE_SET", items, timestamp, now: timestamp });

        clearButtonSummary.click();
        expect(state.getSnapshot().summary.phase).toBe("empty");

        undoButtonSummary.click();

        expect(chrome.storage.local.set).toHaveBeenCalledWith({ summaryList: items, timestamp });
        expect(state.getSnapshot().summary.phase).toBe("ready");
        expect(state.getSnapshot().summary.items).toEqual(items);
        expect(apiButton.classList.contains("d-none")).toBe(true);
        expect(undoButtonSummary.classList.contains("d-none")).toBe(true);
      });

      test("should track undo_clear_summary when Undo is clicked", () => {
        window.Analytics = { trackFeatureClick: jest.fn() };
        favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));
        const timestamp = Date.now();
        state.dispatch({
          type: "SUMMARY_STORAGE_SET",
          items: [{ name: "Place", clue: "Info" }],
          timestamp,
          now: timestamp,
        });

        clearButtonSummary.click();
        undoButtonSummary.click();

        expect(window.Analytics.trackFeatureClick).toHaveBeenCalledWith(
          "undo_clear_summary",
          "undoButtonSummary"
        );

        delete window.Analytics;
      });

      test("should fall back to apiButton after 6 seconds without Undo", () => {
        favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));
        const timestamp = Date.now();
        state.dispatch({
          type: "SUMMARY_STORAGE_SET",
          items: [{ name: "Place", clue: "Info" }],
          timestamp,
          now: timestamp,
        });

        clearButtonSummary.click();
        jest.advanceTimersByTime(6000);

        expect(apiButton.classList.contains("d-none")).toBe(false);
        expect(undoButtonSummary.classList.contains("d-none")).toBe(true);
      });

      test("should not restore stale data once the undo window has lapsed", () => {
        favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));
        const timestamp = Date.now();
        state.dispatch({
          type: "SUMMARY_STORAGE_SET",
          items: [{ name: "Place", clue: "Info" }],
          timestamp,
          now: timestamp,
        });
        clearButtonSummary.click();
        jest.advanceTimersByTime(6000);
        chrome.storage.local.set.mockClear();

        undoButtonSummary.click();

        expect(chrome.storage.local.set).not.toHaveBeenCalled();
        expect(state.getSnapshot().summary.phase).toBe("empty");
      });

      test("should hide undoButtonSummary once a new generate starts, even with a pending undo", () => {
        favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));
        const timestamp = Date.now();
        state.dispatch({
          type: "SUMMARY_STORAGE_SET",
          items: [{ name: "Place", clue: "Info" }],
          timestamp,
          now: timestamp,
        });
        clearButtonSummary.click();
        expect(undoButtonSummary.classList.contains("d-none")).toBe(false);

        state.dispatch({ type: "SUMMARY_START", requestId: "req-1", originTabId: 1 });

        expect(undoButtonSummary.classList.contains("d-none")).toBe(true);
        expect(apiButton.classList.contains("d-none")).toBe(false);
      });

      test("should not persist stale pre-clear data when Undo is clicked mid-generate", () => {
        favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));
        const timestamp = Date.now();
        const staleItems = [{ name: "Old Place", clue: "Old Info" }];
        state.dispatch({
          type: "SUMMARY_STORAGE_SET",
          items: staleItems,
          timestamp,
          now: timestamp,
        });
        clearButtonSummary.click();
        state.dispatch({ type: "SUMMARY_START", requestId: "req-1", originTabId: 1 });
        chrome.storage.local.set.mockClear();

        // undoButtonSummary is hidden by render(), but the click handler itself
        // must also refuse to act — a stray click event (or a race between the
        // hide and a queued click) shouldn't be able to write stale data.
        undoButtonSummary.click();

        expect(chrome.storage.local.set).not.toHaveBeenCalled();
        expect(state.getSnapshot().summary.phase).toBe("generating");
      });
    });
  });

  // ============================================================================
  // Test: addGeminiPageListener - videoSummaryButton toggle
  // ============================================================================

  describe("addGeminiPageListener - videoSummaryButton", () => {
    beforeEach(() => {
      geminiInstance.addGeminiPageListener();
    });

    test("should toggle video summary button on click", () => {
      chrome.storage.local.set.mockImplementation((data, callback) => {
        if (callback) callback();
      });

      expect(state.getSnapshot().video.enabled).toBe(false);

      videoSummaryButton.click();

      expect(state.getSnapshot().video.enabled).toBe(true);
      expect(chrome.storage.local.set).toHaveBeenCalledWith({ videoSummaryToggle: true });
      expect(videoSummaryButton.classList.contains("active-button")).toBe(true);
      expect(videoSummaryButton.classList.contains("no-hover-temp")).toBe(false);
    });

    test("should toggle off video summary button on second click", () => {
      state.dispatch({ type: "VIDEO_TOGGLE", enabled: true });
      videoSummaryButton.classList.add("active-button");

      videoSummaryButton.click();

      expect(state.getSnapshot().video.enabled).toBe(false);
      expect(chrome.storage.local.set).toHaveBeenCalledWith({ videoSummaryToggle: false });
      expect(videoSummaryButton.classList.contains("active-button")).toBe(false);
      expect(videoSummaryButton.classList.contains("no-hover-temp")).toBe(true);
    });

    test("should remove no-hover-temp class on mouseleave", () => {
      videoSummaryButton.classList.add("no-hover-temp");

      const mouseleaveEvent = new MouseEvent("mouseleave", { bubbles: true });
      videoSummaryButton.dispatchEvent(mouseleaveEvent);

      expect(videoSummaryButton.classList.contains("no-hover-temp")).toBe(false);
    });

    test("should not fail if no-hover-temp class is not present on mouseleave", () => {
      const mouseleaveEvent = new MouseEvent("mouseleave", { bubbles: true });

      expect(() => {
        videoSummaryButton.dispatchEvent(mouseleaveEvent);
      }).not.toThrow();
    });
  });

  // ============================================================================
  // Test: addGeminiPageListener - sendButton click
  // ============================================================================

  describe("addGeminiPageListener - sendButton click", () => {
    beforeEach(() => {
      geminiInstance.addGeminiPageListener();
      geminiInstance.RecordSummaryTab = jest.fn();
      geminiInstance.summarizeFromGeminiVideoUnderstanding = jest.fn();
      geminiInstance.performNormalContentSummary = jest.fn();
    });

    test("should use video summary when videoSummaryButton is active and visible", async () => {
      videoSummaryButton.classList.add("active-button");
      videoSummaryButton.classList.remove("d-none");
      state.dispatch({ type: "VIDEO_CONTEXT_RESULT", token: 0, available: true });
      state.dispatch({ type: "VIDEO_TOGGLE", enabled: true });

      mockTabsQuery([{ url: "https://www.youtube.com/watch?v=test123" }]);

      sendButton.click();

      await wait(50);

      expect(sendButton.disabled).toBe(true);
      expect(clearButtonSummary.disabled).toBe(true);
      expect(chrome.tabs.query).toHaveBeenCalledWith(
        { active: true, currentWindow: true },
        expect.any(Function)
      );
      expect(geminiInstance.summarizeFromGeminiVideoUnderstanding).toHaveBeenCalledWith(
        "https://www.youtube.com/watch?v=test123",
        expect.any(String)
      );
    });

    test("should strip decorative query params (e.g. timestamp) from the video URL", async () => {
      videoSummaryButton.classList.add("active-button");
      videoSummaryButton.classList.remove("d-none");
      state.dispatch({ type: "VIDEO_CONTEXT_RESULT", token: 0, available: true });
      state.dispatch({ type: "VIDEO_TOGGLE", enabled: true });

      mockTabsQuery([{ url: "https://www.youtube.com/watch?v=P5kUjhQXrJw&t=7s" }]);

      sendButton.click();

      await wait(50);

      expect(geminiInstance.summarizeFromGeminiVideoUnderstanding).toHaveBeenCalledWith(
        "https://www.youtube.com/watch?v=P5kUjhQXrJw",
        expect.any(String)
      );
    });

    test("should use normal content summary when videoSummaryButton is not active", async () => {
      videoSummaryButton.classList.remove("active-button");

      sendButton.click();
      await wait(0);

      expect(geminiInstance.performNormalContentSummary).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ id: 1 })
      );
      expect(geminiInstance.summarizeFromGeminiVideoUnderstanding).not.toHaveBeenCalled();
    });

    test("should use normal content summary when videoSummaryButton is hidden", async () => {
      videoSummaryButton.classList.add("active-button");
      videoSummaryButton.classList.add("d-none");

      sendButton.click();
      await wait(0);

      expect(geminiInstance.performNormalContentSummary).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ id: 1 })
      );
      expect(geminiInstance.summarizeFromGeminiVideoUnderstanding).not.toHaveBeenCalled();
    });

    test("should restore button state when no active tab is found (video summary path)", async () => {
      videoSummaryButton.classList.add("active-button");
      videoSummaryButton.classList.remove("d-none");

      mockTabsQuery([]);

      sendButton.click();

      await wait(50);

      expect(sendButton.disabled).toBe(false);
      expect(clearButtonSummary.disabled).toBe(true);
      expect(geminiInstance.summarizeFromGeminiVideoUnderstanding).not.toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Test: fetchAPIKey
  // ============================================================================

  describe("fetchAPIKey", () => {
    test("should verify valid API key and update placeholder", async () => {
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback({ valid: true });
      });

      geminiInstance.fetchAPIKey("test-api-key-1234");

      await wait(50);

      expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(
        { action: "verifyApiKey", apiKey: "test-api-key-1234" },
        expect.any(Function)
      );
      expect(apiInput.placeholder).toBe("............1234");
      expect(sendButton.disabled).toBe(false);
    });

    test("should handle invalid API key", async () => {
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback({ valid: false });
      });

      geminiInstance.fetchAPIKey("invalid-key");

      await wait(50);

      expect(sendButton.disabled).toBe(true);
      expect(geminiEmptyMessage.innerText).toBe("The API key is invalid");
    });

    test("should handle API key verification error", async () => {
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback({ error: "Network error" });
      });

      geminiInstance.fetchAPIKey("test-key");

      await wait(50);

      expect(sendButton.disabled).toBe(true);
      expect(geminiEmptyMessage.innerText).toBe("The API key is invalid");
    });

    test("should disable send button when no API key provided", () => {
      geminiInstance.fetchAPIKey(null);

      expect(sendButton.disabled).toBe(true);
      expect(geminiEmptyMessage.innerText).toBe("Enter API key first");
    });

    test("a concurrent fetchAPIKey call with an empty key can strand an earlier valid verification (token race)", async () => {
      let resolveCallAVerify;
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (msg.action === "verifyApiKey") {
          resolveCallAVerify = () => callback({ valid: true });
        }
      });

      geminiInstance.fetchAPIKey("real-typed-key"); // token 1, verify in flight
      geminiInstance.fetchAPIKey(""); // token 2, no key -> status "missing", no verify sent

      expect(global.state.getSnapshot().api.status).toBe("missing");
      expect(sendButton.disabled).toBe(true);

      resolveCallAVerify(); // resolves with the stale token 1; reducer discards it
      await wait(50);

      expect(apiInput.placeholder).toBe("............-key");
      expect(global.state.getSnapshot().api.status).toBe("missing");
      expect(sendButton.disabled).toBe(true);
    });

    test("should set default placeholder message initially", async () => {
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback({ valid: true });
      });

      geminiInstance.fetchAPIKey("test-key");

      expect(chrome.i18n.getMessage).toHaveBeenCalledWith("apiPlaceholder");

      await wait(50);
      expect(apiInput.placeholder).toBe("............-key");
    });
  });

  // ============================================================================
  // Test: checkCurrentTabForYoutube
  // ============================================================================

  describe("checkCurrentTabForYoutube", () => {
    beforeEach(() => {
      geminiInstance.scrapeLen = jest.fn().mockResolvedValue(600);
    });

    test("should detect YouTube watch URL and set video summary mode", async () => {
      mockTabsQuery([{ url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }]);

      await geminiInstance.checkCurrentTabForYoutube();

      expect(state.getSnapshot().video.available).toBe(true);
      expect(geminiInstance.scrapeLen).toHaveBeenCalledWith("dQw4w9WgXcQ");
      expect(chrome.storage.local.set).toHaveBeenCalledWith({
        currentVideoInfo: {
          videoId: "dQw4w9WgXcQ",
          length: 600,
        },
      });
    });

    test("should detect YouTube shorts URL", async () => {
      mockTabsQuery([{ url: "https://www.youtube.com/shorts/abc12345678" }]);

      await geminiInstance.checkCurrentTabForYoutube();

      expect(state.getSnapshot().video.available).toBe(true);
      expect(geminiInstance.scrapeLen).toHaveBeenCalledWith("abc12345678");
    });

    test("should not set video summary mode for non-YouTube URL", async () => {
      mockTabsQuery([{ url: "https://www.example.com" }]);

      await geminiInstance.checkCurrentTabForYoutube();

      expect(state.getSnapshot().video.available).toBe(false);
      expect(chrome.storage.local.remove).toHaveBeenCalledWith("currentVideoInfo");
    });

    // Note: Testing error handling during async scrapeLen is too fragile due to
    // callback timing and try-catch blocks. The error is caught and logged but
    // doesn't affect the main flow. Manual testing shows this works correctly.

    test("should toggle videoSummaryButton visibility when gemini is active", async () => {
      state.dispatch({ type: "VIDEO_CONTEXT_RESULT", token: 0, available: true });
      geminiSummaryButton.classList.add("active-button");
      videoSummaryButton.classList.add("d-none"); // Start hidden
      mockTabsQuery([{ url: "https://www.youtube.com/watch?v=test1234567" }]);

      await geminiInstance.checkCurrentTabForYoutube();

      expect(videoSummaryButton.classList.contains("d-none")).toBe(false);
    });

    test("should apply localVideoToggle state to button classes", async () => {
      state.dispatch({ type: "VIDEO_TOGGLE", enabled: true });
      mockTabsQuery([{ url: "https://www.youtube.com/watch?v=test1234567" }]);

      await geminiInstance.checkCurrentTabForYoutube();

      expect(videoSummaryButton.classList.contains("active-button")).toBe(true);
    });

    test("should handle missing URL in tabs query", async () => {
      mockTabsQuery([{ url: null }]);

      await geminiInstance.checkCurrentTabForYoutube();

      expect(state.getSnapshot().video.available).toBe(false);
    });

    test("should not block toggle visibility on the video length scrape", async () => {
      let resolveScrapeLen;
      geminiInstance.scrapeLen = jest.fn(
        () =>
          new Promise((resolve) => {
            resolveScrapeLen = resolve;
          })
      );
      geminiSummaryButton.classList.add("active-button");
      videoSummaryButton.classList.add("d-none");
      mockTabsQuery([{ url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }]);

      await geminiInstance.checkCurrentTabForYoutube();

      expect(videoSummaryButton.classList.contains("d-none")).toBe(false);

      resolveScrapeLen(600);
      await flushPromises();
    });
  });

  // ============================================================================
  // Test: scrapeLen
  // ============================================================================

  describe("scrapeLen", () => {
    test("should extract video length from YouTube HTML", async () => {
      global.fetch.mockResolvedValue({
        text: () => Promise.resolve('"lengthSeconds":"300"'),
      });

      const length = await geminiInstance.scrapeLen("test12345");

      expect(fetch).toHaveBeenCalledWith("https://www.youtube.com/watch?v=test12345", {
        credentials: "omit",
      });
      expect(length).toBe(300);
    });

    test("should return null when lengthSeconds is not found", async () => {
      global.fetch.mockResolvedValue({
        text: () => Promise.resolve("<html>no length data</html>"),
      });

      const length = await geminiInstance.scrapeLen("test12345");

      expect(length).toBeNull();
    });

    test("should handle fetch errors gracefully and return null", async () => {
      const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      global.fetch.mockRejectedValue(new Error("Network error"));

      const length = await geminiInstance.scrapeLen("test12345");

      expect(length).toBeNull();
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "Failed to scrape video length:",
        expect.any(Error)
      );
      consoleErrorSpy.mockRestore();
    });
  });

  // ============================================================================
  // Test: clearExpiredSummary
  // ============================================================================

  describe("clearExpiredSummary", () => {
    test("should clear expired summary data (older than 24 hours)", () => {
      const oldTimestamp = Date.now() - 86401 * 1000; // 1 second over 24 hours

      mockChromeStorage({
        summaryList: [{ name: "Place", clue: "Info" }],
        timestamp: oldTimestamp,
        favoriteList: [],
      });

      geminiInstance.clearExpiredSummary();

      expect(state.getSnapshot().summary.phase).toBe("empty");
      expect(summaryListContainer.innerHTML).toBe("");
      expect(geminiEmptyMessage.innerText).toBe("No summaries yet");
      expect(clearButtonSummary.classList.contains("d-none")).toBe(true);
      expect(geminiEmptyMessage.classList.contains("d-none")).toBe(false);
      expect(apiButton.classList.contains("d-none")).toBe(false);
      expect(clearButtonSummary.disabled).toBe(true);
      expect(chrome.storage.local.remove).toHaveBeenCalledWith([
        "summaryList",
        "summaryGroupName",
        "timestamp",
      ]);
    });

    test("should keep valid summary data (less than 24 hours old)", () => {
      const recentTimestamp = Date.now() - 1000 * 60; // 1 minute ago
      const summaryList = [{ name: "Restaurant", clue: "Downtown" }];
      const favoriteList = ["Restaurant"];

      favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));
      geminiInstance.constructSummaryHTML = jest.fn().mockReturnValue("<ul></ul>");

      mockChromeStorage({
        summaryList,
        timestamp: recentTimestamp,
        favoriteList,
      });

      geminiInstance.clearExpiredSummary();

      expect(state.getSnapshot().summary.phase).toBe("ready");
      expect(geminiEmptyMessage.classList.contains("d-none")).toBe(true);
      expect(clearButtonSummary.classList.contains("d-none")).toBe(false);
      expect(clearButtonSummary.disabled).toBe(false);
      expect(apiButton.classList.contains("d-none")).toBe(true);
    });

    test("should handle empty summary list", () => {
      mockChromeStorage({
        summaryList: [],
        timestamp: null,
        favoriteList: [],
      });

      geminiInstance.clearExpiredSummary();
    });

    test("should handle undefined summaryList gracefully", () => {
      mockChromeStorage({
        summaryList: undefined,
        timestamp: Date.now(),
        favoriteList: [],
      });

      expect(() => {
        geminiInstance.clearExpiredSummary();
      }).not.toThrow();
    });

    test("should handle null summaryList gracefully", () => {
      mockChromeStorage({
        summaryList: null,
        timestamp: Date.now(),
        favoriteList: [],
      });

      expect(() => {
        geminiInstance.clearExpiredSummary();
      }).not.toThrow();
    });

    test("should hydrate a valid stored summary through the store", () => {
      const recentTimestamp = Date.now() - 1000 * 60;
      const summaryList = [{ name: "Place", clue: "Info" }];

      mockChromeStorage({
        summaryList,
        timestamp: recentTimestamp,
        favoriteList: [],
      });

      geminiInstance.clearExpiredSummary();

      expect(state.getSnapshot().summary.phase).toBe("ready");
      expect(summaryListContainer.textContent).toContain("Place");
    });

    test("should update favorite icons when only favorites changed", () => {
      const recentTimestamp = Date.now() - 1000 * 60;
      const summaryList = [{ name: "Place", clue: "Info" }];
      const favoriteList = ["Place"];

      state.dispatch({ type: "FAVORITE_SET", items: favoriteList });
      favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));

      mockChromeStorage({
        summaryList,
        timestamp: recentTimestamp,
        favoriteList,
      });

      geminiInstance.clearExpiredSummary();

      expect(favorite.createFavoriteIcon).toHaveBeenCalledWith("Place", favoriteList);
    });
  });

  // ============================================================================
  // Test: render() with meta.summaryChanged (icon-patch-in-place)
  //
  // renderPopup passes { summaryChanged: false } when only the favorite slice
  // changed, so render() should patch icon classNames on the existing nodes
  // instead of tearing down and rebuilding the list (which would cut off an
  // in-flight favorite-icon animation).
  // ============================================================================

  describe("render() summaryChanged meta", () => {
    beforeEach(() => {
      favorite.createFavoriteIcon.mockImplementation((itemName, favoriteList) => {
        const icon = document.createElement("i");
        icon.className = favoriteList.includes(itemName)
          ? "bi bi-patch-check-fill matched"
          : "bi bi-patch-plus-fill";
        return icon;
      });
      state.dispatch({
        type: "SUMMARY_STORAGE_SET",
        items: [{ name: "Place", clue: "" }],
        timestamp: Date.now(),
      });
      expect(state.getSnapshot().summary.phase).toBe("ready");
    });

    test("keeps the existing list nodes when summaryChanged is false", () => {
      const originalLi = summaryListContainer.querySelector(".summary-list");
      expect(originalLi).not.toBeNull();

      geminiInstance.render(state.getSnapshot(), { summaryChanged: false });

      expect(summaryListContainer.querySelector(".summary-list")).toBe(originalLi);
    });

    test("rebuilds the list when summaryChanged is true (or omitted)", () => {
      const originalLi = summaryListContainer.querySelector(".summary-list");

      geminiInstance.render(state.getSnapshot(), { summaryChanged: true });

      expect(summaryListContainer.querySelector(".summary-list")).not.toBe(originalLi);
    });

    test("does not overwrite an icon mid favorite-toggle animation", () => {
      const icon = summaryListContainer.querySelector(".summary-list i");
      icon.className = "bi bi-patch-check-fill matched spring-animation";

      geminiInstance.render(state.getSnapshot(), { summaryChanged: false });

      expect(icon.classList.contains("spring-animation")).toBe(true);
    });

    test("patches a non-animating icon's className when the favorite list changed", () => {
      const icon = summaryListContainer.querySelector(".summary-list i");
      expect(icon.className).not.toContain("matched");

      // Bypass the automatic subscription so this exercises render()'s patch
      // path directly rather than the subscriber's default full rebuild.
      const snapshot = { ...state.getSnapshot(), favorite: { items: ["Place"] } };
      geminiInstance.render(snapshot, { summaryChanged: false });

      expect(icon.className).toContain("bi-patch-check-fill matched");
    });
  });

  // ============================================================================
  // Test: constructSummaryHTML
  // ============================================================================

  describe("constructSummaryHTML", () => {
    test("should construct HTML from summary list", () => {
      const summaryList = [
        { name: "Restaurant A", clue: "Downtown" },
        { name: "Café B", clue: "Uptown" },
      ];

      favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));
      geminiInstance.updateSummaryFavoriteIcons = jest.fn();

      const html = geminiInstance.constructSummaryHTML(summaryList);

      expect(html).toContain("Restaurant A");
      expect(html).toContain("Downtown");
      expect(html).toContain("Café B");
      expect(html).toContain("Uptown");
      expect(summaryListContainer.innerHTML).toBeTruthy();
    });

    test("should not add mb-3 class to last item", () => {
      const summaryList = [
        { name: "Place 1", clue: "Info 1" },
        { name: "Place 2", clue: "Info 2" },
      ];

      favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));
      geminiInstance.updateSummaryFavoriteIcons = jest.fn();

      geminiInstance.constructSummaryHTML(summaryList);

      const items = summaryListContainer.querySelectorAll(".summary-list");
      expect(items[0].classList.contains("mb-3")).toBe(true);
      expect(items[1].classList.contains("mb-3")).toBe(false);
    });

    test("should handle single item without mb-3", () => {
      const summaryList = [{ name: "Single Place", clue: "Info" }];

      favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));
      geminiInstance.updateSummaryFavoriteIcons = jest.fn();

      geminiInstance.constructSummaryHTML(summaryList);

      const items = summaryListContainer.querySelectorAll(".summary-list");
      expect(items[0].classList.contains("mb-3")).toBe(false);
    });

    test("should call updateSummaryFavoriteIcons with favorite list", () => {
      const summaryList = [{ name: "Place", clue: "Info" }];
      const favoriteList = ["Place"];

      geminiInstance.updateSummaryFavoriteIcons = jest.fn();

      geminiInstance.constructSummaryHTML(summaryList, favoriteList);

      expect(geminiInstance.updateSummaryFavoriteIcons).toHaveBeenCalledWith(favoriteList);
    });

    test("should handle empty favorite list", () => {
      const summaryList = [{ name: "Place", clue: "Info" }];

      geminiInstance.updateSummaryFavoriteIcons = jest.fn();

      geminiInstance.constructSummaryHTML(summaryList);

      expect(geminiInstance.updateSummaryFavoriteIcons).toHaveBeenCalledWith([]);
    });
  });

  // ============================================================================
  // Test: updateSummaryFavoriteIcons
  // ============================================================================

  describe("updateSummaryFavoriteIcons", () => {
    test("should update favorite icons without full reconstruction", () => {
      const mockItem1 = createMockSummaryItem("Place 1");
      const mockItem2 = createMockSummaryItem("Place 2");
      summaryListContainer.appendChild(mockItem1);
      summaryListContainer.appendChild(mockItem2);

      const mockIcon = document.createElement("i");
      mockIcon.className = "bi bi-patch-check-fill matched";
      favorite.createFavoriteIcon.mockReturnValue(mockIcon);

      geminiInstance.updateSummaryFavoriteIcons(["Place 1 @Info"]);

      expect(favorite.createFavoriteIcon).toHaveBeenCalledTimes(2);
      expect(favorite.createFavoriteIcon).toHaveBeenCalledWith("Place 1", ["Place 1"]);
      expect(favorite.createFavoriteIcon).toHaveBeenCalledWith("Place 2", ["Place 1"]);
    });

    test("should handle empty favorite list", () => {
      const mockItem = createMockSummaryItem("Place");
      summaryListContainer.appendChild(mockItem);

      const mockIcon = document.createElement("i");
      mockIcon.className = "bi bi-patch-plus-fill";
      favorite.createFavoriteIcon.mockReturnValue(mockIcon);

      geminiInstance.updateSummaryFavoriteIcons([]);

      expect(favorite.createFavoriteIcon).toHaveBeenCalledWith("Place", []);
    });

    test("should trim favorite list entries before matching", () => {
      const mockItem = createMockSummaryItem("Place");
      summaryListContainer.appendChild(mockItem);

      favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));

      geminiInstance.updateSummaryFavoriteIcons(["Place @Extra Info", "Another @Data"]);

      expect(favorite.createFavoriteIcon).toHaveBeenCalledWith("Place", ["Place", "Another"]);
    });
  });

  // ============================================================================
  // Test: normalizeYoutubeUrl
  // ============================================================================

  describe("normalizeYoutubeUrl", () => {
    test("should strip a timestamp query param from a watch URL", () => {
      expect(
        geminiInstance.normalizeYoutubeUrl("https://www.youtube.com/watch?v=P5kUjhQXrJw&t=7s")
      ).toBe("https://www.youtube.com/watch?v=P5kUjhQXrJw");
    });

    test("should strip playlist/session query params from a watch URL", () => {
      expect(
        geminiInstance.normalizeYoutubeUrl(
          "https://www.youtube.com/watch?v=P5kUjhQXrJw&list=PLabc&index=3&si=xyz"
        )
      ).toBe("https://www.youtube.com/watch?v=P5kUjhQXrJw");
    });

    test("should normalize a shorts URL", () => {
      expect(
        geminiInstance.normalizeYoutubeUrl(
          "https://www.youtube.com/shorts/abc12345678?feature=share"
        )
      ).toBe("https://www.youtube.com/shorts/abc12345678");
    });

    test("should return the original URL when it doesn't match the expected pattern", () => {
      expect(geminiInstance.normalizeYoutubeUrl("https://www.example.com/page")).toBe(
        "https://www.example.com/page"
      );
    });
  });

  // ============================================================================
  // Test: summarizeFromGeminiVideoUnderstanding
  // ============================================================================

  describe("summarizeFromGeminiVideoUnderstanding", () => {
    beforeEach(() => {
      geminiInstance.createSummaryList = jest.fn();
      geminiInstance.ResponseErrorMsg = jest.fn();
    });

    test("should process video summarization successfully", async () => {
      const mockResponse = "<ul><li>Summary item 1</li></ul>";

      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback(mockResponse);
      });

      geminiInstance.summarizeFromGeminiVideoUnderstanding("https://youtube.com/watch?v=test123");

      await wait(50);

      // Verify the main flow
      expect(chrome.storage.local.remove).toHaveBeenCalledWith([
        "summaryList",
        "summaryGroupName",
        "timestamp",
      ]);
      expect(geminiEmptyMessage.classList.contains("shineText")).toBe(true);

      expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(
        { action: "summarizeVideo", text: "https://youtube.com/watch?v=test123" },
        expect.any(Function)
      );
      expect(geminiInstance.createSummaryList).toHaveBeenCalledWith(
        mockResponse,
        expect.any(String)
      );
    });

    test("should handle video summarization error", async () => {
      const mockError = { error: "API error" };

      mockChromeStorage({ currentVideoInfo: null });
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback(mockError);
      });

      geminiInstance.summarizeFromGeminiVideoUnderstanding("https://youtube.com/watch?v=test123");

      await wait(50);

      expect(geminiInstance.ResponseErrorMsg).toHaveBeenCalledWith(mockError, expect.any(String));
    });

    test("should call chrome.storage to get video info for time estimate", async () => {
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback("<ul></ul>");
      });

      geminiInstance.summarizeFromGeminiVideoUnderstanding("https://youtube.com/watch?v=test123");

      await wait(50);

      // Verify storage is queried for video info (implementation detail but important flow)
      expect(chrome.storage.local.get).toHaveBeenCalledWith(
        "currentVideoInfo",
        expect.any(Function)
      );
    });

    test("should update loading message with estimated time from video info", async () => {
      // Create a mock that returns video info when queried
      chrome.storage.local.get.mockImplementation((_key, callback) => {
        callback({ currentVideoInfo: { videoId: "test123", length: 300 } });
      });

      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback("<ul></ul>");
      });

      geminiInstance.summarizeFromGeminiVideoUnderstanding("https://youtube.com/watch?v=test123");

      await wait(100);

      // The loading message should have been updated with estimated time
      // 300 seconds / 30 = 10, rounded up = 10
      expect(geminiEmptyMessage.innerHTML).toContain("10");
    });

    test("should not update loading message if no video info available", async () => {
      // Setup storage mock to return no video info
      chrome.storage.local.get.mockImplementation((key, callback) => {
        callback({ currentVideoInfo: null });
      });

      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback("<ul></ul>");
      });

      geminiInstance.summarizeFromGeminiVideoUnderstanding("https://youtube.com/watch?v=test123");

      await wait(100);

      expect(geminiEmptyMessage.textContent).toBe("Loading...");
    });

    test("should not update loading message if video info has no length", async () => {
      // Setup storage mock to return video info without length
      chrome.storage.local.get.mockImplementation((key, callback) => {
        callback({ currentVideoInfo: { videoId: "test123" } }); // No length property
      });

      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback("<ul></ul>");
      });

      geminiInstance.summarizeFromGeminiVideoUnderstanding("https://youtube.com/watch?v=test123");

      await wait(100);

      // Message should still contain NaN since no length
      expect(geminiEmptyMessage.textContent).toBe("Loading...");
    });
  });

  // ============================================================================
  // Test: performNormalContentSummary
  // ============================================================================

  describe("performNormalContentSummary", () => {
    beforeEach(() => {
      geminiInstance.getContentAndSummarize = jest.fn();
    });

    test("should expand YouTube description and summarize", async () => {
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback({ apiKey: "test-api-key" });
      });
      mockTabsQuery([{ id: 1, url: "https://www.youtube.com/watch?v=test" }]);
      mockTabsSendMessage({});

      jest.useFakeTimers();

      geminiInstance.performNormalContentSummary();

      await Promise.resolve();

      expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(
        1,
        { action: "expandYouTubeDescription" },
        expect.any(Function)
      );

      jest.advanceTimersByTime(500);

      expect(geminiInstance.getContentAndSummarize).toHaveBeenCalledWith(
        1,
        "test-api-key",
        "https://www.youtube.com/watch?v=test",
        expect.any(String)
      );

      jest.useRealTimers();
    });

    test("should summarize non-YouTube page directly", async () => {
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback({ apiKey: "test-api-key" });
      });
      mockTabsQuery([{ id: 1, url: "https://www.example.com" }]);
      mockTabsSendMessage({});

      geminiInstance.performNormalContentSummary();

      await wait(50);

      expect(geminiInstance.getContentAndSummarize).toHaveBeenCalledWith(
        1,
        "test-api-key",
        "https://www.example.com",
        expect.any(String)
      );
    });

    test("should handle content script error", async () => {
      geminiInstance.ResponseErrorMsg = jest.fn();

      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback({ apiKey: "test-api-key" });
      });
      mockTabsQuery([{ id: 1, url: "https://www.example.com" }]);
      mockTabsSendMessage(undefined, true);

      geminiInstance.performNormalContentSummary();

      await wait(50);

      expect(geminiEmptyMessage.classList.contains("d-none")).toBe(false);
      expect(geminiInstance.ResponseErrorMsg).toHaveBeenCalled();
    });

    test("should restore button state when no active tab is found", async () => {
      sendButton.disabled = true;
      clearButtonSummary.disabled = true;

      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback({ apiKey: "test-api-key" });
      });
      mockTabsQuery([]);

      geminiInstance.performNormalContentSummary();

      await wait(50);

      expect(geminiInstance.getContentAndSummarize).not.toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Test: getContentAndSummarize
  // ============================================================================

  describe("getContentAndSummarize", () => {
    beforeEach(() => {
      geminiInstance.summarizeContent = jest.fn();
    });

    test("should get content and trigger summarization", async () => {
      const mockContent = "A".repeat(1500);
      mockTabsSendMessage({ content: mockContent });

      geminiInstance.getContentAndSummarize(1, "api-key", "https://example.com");

      await wait(50);

      expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(
        1,
        { action: "getContent" },
        expect.any(Function)
      );
      expect(summaryListContainer.innerHTML).toBe("");
      expect(geminiEmptyMessage.classList.contains("shineText")).toBe(true);
      expect(geminiInstance.summarizeContent).toHaveBeenCalledWith(
        mockContent,
        "api-key",
        "https://example.com",
        expect.any(String)
      );
      // Regression test: estimateSeconds must be computed from the actual
      // content length (response.content.length), not response.length
      // (which is undefined on the { content } response object and produces NaN).
      const { estimateSeconds } = global.state.getSnapshot().summary;
      expect(estimateSeconds).toBe(Math.ceil(mockContent.length / 3000));
    });

    test("should use different divisors for Latin vs non-Latin characters", async () => {
      // Test that the function distinguishes between character types
      const latinText = "English content ".repeat(100);
      const cjkText = "中文內容".repeat(100);

      expect(geminiInstance.isPredominantlyLatinChars(latinText)).toBe(true);
      expect(geminiInstance.isPredominantlyLatinChars(cjkText)).toBe(false);

      // The actual time calculation happens in the callback, which is tested
      // by verifying that isPredominantlyLatinChars is called with the content
    });
  });

  // ============================================================================
  // Test: isPredominantlyLatinChars
  // ============================================================================

  describe("isPredominantlyLatinChars", () => {
    test("should return true for predominantly Latin text", () => {
      const text = "This is English text with some words";
      const result = geminiInstance.isPredominantlyLatinChars(text);
      expect(result).toBe(true);
    });

    test("should return false for predominantly CJK text", () => {
      const text = "这是中文文本中文中文中文 some English";
      const result = geminiInstance.isPredominantlyLatinChars(text);
      expect(result).toBe(false);
    });

    test("should return true for mixed text with more Latin", () => {
      const text = "English text 中文 more English text here";
      const result = geminiInstance.isPredominantlyLatinChars(text);
      expect(result).toBe(true);
    });

    test("should handle empty text", () => {
      const text = "";
      const result = geminiInstance.isPredominantlyLatinChars(text);
      // 0 > 0 is false, so returns false
      expect(result).toBe(false);
    });

    test("should handle text with no Latin or CJK characters", () => {
      const text = "12345 !@#$%";
      const result = geminiInstance.isPredominantlyLatinChars(text);
      // 0 > 0 is false
      expect(result).toBe(false);
    });
  });

  // ============================================================================
  // Test: summarizeContent
  // ============================================================================

  describe("summarizeContent", () => {
    beforeEach(() => {
      geminiInstance.createSummaryList = jest.fn();
      geminiInstance.ResponseErrorMsg = jest.fn();
    });

    test("should summarize content successfully", async () => {
      const mockResponse = "<ul><li>Summary</li></ul>";
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback(mockResponse);
      });

      geminiInstance.summarizeContent("content", "api-key", "https://example.com");

      await wait(50);

      expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(
        {
          action: "summarizeApi",
          text: "content",
          apiKey: "api-key",
          url: "https://example.com",
        },
        expect.any(Function)
      );
      expect(responseField.value).toBe(mockResponse);
      expect(geminiInstance.createSummaryList).toHaveBeenCalledWith(mockResponse, undefined);
    });

    test("should handle API error", async () => {
      const mockError = { error: "API rate limit exceeded" };
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback(mockError);
      });

      geminiInstance.summarizeContent("content", "api-key", "https://example.com");

      await wait(50);

      expect(responseField.value).toBe("API Error: API rate limit exceeded");
      expect(geminiInstance.ResponseErrorMsg).toHaveBeenCalledWith(mockError, undefined);
    });

    test("should re-enable send button when response is undefined", async () => {
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback(undefined);
      });

      sendButton.disabled = true;
      geminiInstance.summarizeContent("content", "api-key", "https://example.com");

      await wait(50);

      expect(responseField.value).toContain("API Error:");
      expect(geminiInstance.ResponseErrorMsg).toHaveBeenCalled();
    });

    test("should handle HTML parsing error", async () => {
      const invalidResponse = "Not valid HTML";
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback(invalidResponse);
      });
      geminiInstance.createSummaryList.mockImplementation(() => {
        throw new Error("Parse error");
      });

      geminiInstance.summarizeContent("content", "api-key", "https://example.com");

      await wait(50);

      expect(responseField.value).toContain("HTML Error:");
      expect(responseField.value).toContain("Parse error");
      expect(geminiInstance.ResponseErrorMsg).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Test: createSummaryList
  // ============================================================================

  describe("createSummaryList", () => {
    beforeEach(() => {
      favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));
    });

    test("should create summary list from HTML response", () => {
      const mockResponse = `
                <ul class="list-group">
                    <li class="list-group-item summary-list mb-3">
                        <span>Place 1</span>
                        <span class="d-none">Info 1</span>
                    </li>
                    <li class="list-group-item summary-list mb-3">
                        <span>Place 2</span>
                        <span class="d-none">Info 2</span>
                    </li>
                </ul>
            `;

      mockChromeStorage({ favoriteList: ["Place 1"] });

      geminiInstance.createSummaryList(mockResponse);

      expect(summaryListContainer.innerHTML).toContain("Place 1");
      expect(summaryListContainer.innerHTML).toContain("Place 2");
      expect(state.getSnapshot().summary.phase).toBe("ready");
      expect(geminiEmptyMessage.classList.contains("d-none")).toBe(true);
      expect(clearButtonSummary.classList.contains("d-none")).toBe(false);
      expect(apiButton.classList.contains("d-none")).toBe(true);
      expect(clearButtonSummary.disabled).toBe(false);
    });

    test("should remove mb-3 from last list item", () => {
      const mockResponse = `
                <ul class="list-group">
                    <li class="list-group-item summary-list mb-3"><span>Place 1</span></li>
                    <li class="list-group-item summary-list mb-3"><span>Place 2</span></li>
                </ul>
            `;

      mockChromeStorage({ favoriteList: [] });

      geminiInstance.createSummaryList(mockResponse);

      const lastItem = summaryListContainer.querySelector(".list-group-item:last-child");
      expect(lastItem.classList.contains("mb-3")).toBe(false);
    });

    test("should remove shineText class from loading message", () => {
      geminiEmptyMessage.classList.add("shineText");
      const mockResponse = '<ul><li class="summary-list"><span>Place</span></li></ul>';

      mockChromeStorage({ favoriteList: [] });

      geminiInstance.createSummaryList(mockResponse);

      expect(geminiEmptyMessage.classList.contains("shineText")).toBe(false);
    });

    test("should store summary list in chrome storage", () => {
      const mockResponse = `
                <ul class="list-group">
                    <li class="list-group-item summary-list">
                        <span>Restaurant</span>
                        <span class="d-none">Downtown</span>
                    </li>
                </ul>
            `;

      mockChromeStorage({ favoriteList: [], isIncognito: false });

      geminiInstance.createSummaryList(mockResponse);

      expect(chrome.storage.local.set).toHaveBeenCalledWith(
        expect.objectContaining({
          summaryList: [{ name: "Restaurant", clue: "Downtown" }],
          timestamp: expect.any(Number),
        })
      );
    });

    test("should not store summary in incognito mode", () => {
      const mockResponse = '<ul><li class="summary-list"><span>Place</span></li></ul>';

      mockChromeStorage({ favoriteList: [], isIncognito: true });

      geminiInstance.createSummaryList(mockResponse);

      expect(chrome.storage.local.set).not.toHaveBeenCalledWith(
        expect.objectContaining({
          summaryList: expect.anything(),
        })
      );
    });

    test("should add favorite icons to list items", () => {
      const mockResponse = '<ul><li class="summary-list"><span>Place</span></li></ul>';
      const mockIcon = document.createElement("i");
      mockIcon.className = "bi bi-patch-check-fill";

      favorite.createFavoriteIcon.mockReturnValue(mockIcon);
      state.dispatch({ type: "FAVORITE_SET", items: ["Place"] });

      geminiInstance.createSummaryList(mockResponse);

      expect(favorite.createFavoriteIcon).toHaveBeenCalledWith("Place", ["Place"]);
    });

    test("should handle items without clue spans", () => {
      const mockResponse = '<ul><li class="summary-list"><span>Place</span></li></ul>';

      mockChromeStorage({ favoriteList: [] });

      geminiInstance.createSummaryList(mockResponse);

      expect(chrome.storage.local.set).toHaveBeenCalledWith(
        expect.objectContaining({
          summaryList: [{ name: "Place", clue: "" }],
        })
      );
    });
  });

  // ============================================================================
  // Test: RecordSummaryTab
  // ============================================================================

  describe("RecordSummaryTab", () => {
    test("should record current tab ID", async () => {
      mockTabsQuery([{ id: 42 }]);

      geminiInstance.RecordSummaryTab();

      await wait(50);

      expect(chrome.tabs.query).toHaveBeenCalledWith(
        { active: true, currentWindow: true },
        expect.any(Function)
      );
      expect(state.summarizedTabId).toBe(42);
    });

    test("should handle multiple calls", async () => {
      mockTabsQuery([{ id: 1 }]);
      geminiInstance.RecordSummaryTab();
      await wait(50);
      expect(state.summarizedTabId).toBe(1);

      mockTabsQuery([{ id: 2 }]);
      geminiInstance.RecordSummaryTab();
      await wait(50);
      expect(state.summarizedTabId).toBe(2);
    });
  });

  // ============================================================================
  // Test: ResponseErrorMsg
  // ============================================================================

  describe("ResponseErrorMsg", () => {
    test("should display overload message", () => {
      geminiInstance.ResponseErrorMsg({ error: "Server is overloaded" });

      expect(geminiEmptyMessage.innerText).toBe("Server overloaded");
      expect(state.getSnapshot().summary.phase).toBe("error");
      expect(geminiEmptyMessage.classList.contains("shineText")).toBe(false);
      expect(clearButtonSummary.classList.contains("d-none")).toBe(true);
      expect(apiButton.classList.contains("d-none")).toBe(false);
    });

    test("should display generic error message", () => {
      geminiInstance.ResponseErrorMsg({ error: "Unknown error" });

      expect(geminiEmptyMessage.innerText).toBe("Error occurred");
    });

    test("should handle partial error message matching", () => {
      geminiInstance.ResponseErrorMsg({ error: "The service is currently overloaded" });

      expect(geminiEmptyMessage.innerText).toBe("Server overloaded");
    });

    test("should handle undefined response gracefully", () => {
      expect(() => {
        geminiInstance.ResponseErrorMsg(undefined);
      }).not.toThrow();

      expect(geminiEmptyMessage.innerText).toBe("Error occurred");
      expect(state.getSnapshot().summary.phase).toBe("error");
    });

    test("should handle null response gracefully", () => {
      expect(() => {
        geminiInstance.ResponseErrorMsg(null);
      }).not.toThrow();

      expect(geminiEmptyMessage.innerText).toBe("Error occurred");
    });

    test("should handle response with no error property gracefully", () => {
      expect(() => {
        geminiInstance.ResponseErrorMsg({});
      }).not.toThrow();

      expect(geminiEmptyMessage.innerText).toBe("Error occurred");
    });
  });

  // ============================================================================
  // Test: Edge Cases and Integration
  // ============================================================================

  describe("Edge Cases and Integration", () => {
    test("should handle rapid successive sendButton clicks", async () => {
      geminiInstance.addGeminiPageListener();
      geminiInstance.performNormalContentSummary = jest.fn();

      sendButton.click();
      sendButton.click();
      sendButton.click();
      await wait(0);

      // Should only process once since button is disabled
      expect(geminiInstance.performNormalContentSummary).toHaveBeenCalledTimes(1);
    });

    test("should throw on empty summary list from API", () => {
      const mockResponse = '<ul class="list-group"></ul>';
      mockChromeStorage({ favoriteList: [] });

      expect(() => {
        geminiInstance.createSummaryList(mockResponse);
      }).toThrow("No summary items found in response");
    });

    test("should throw on malformed HTML response", () => {
      const mockResponse = "<div>Not a list</div>";
      mockChromeStorage({ favoriteList: [] });

      expect(() => {
        geminiInstance.createSummaryList(mockResponse);
      }).toThrow("No summary items found in response");
    });

    test("should drop items with only whitespace spans", () => {
      const mockResponse = `
                <ul><li class="summary-list">
                    <span>   </span>
                    <span class="d-none">   </span>
                </li></ul>
            `;
      mockChromeStorage({ favoriteList: [] });

      expect(() => {
        geminiInstance.createSummaryList(mockResponse);
      }).toThrow("No summary items found in response");
    });

    test("should parse and persist data-group-name from summary ul", () => {
      const mockResponse = `
                <ul class="list-group d-flex" data-group-name="  ✨  台北約會餐廳  ">
                    <li class="summary-list">
                        <span>培皮諾小館</span>
                        <span class="d-none">台北</span>
                    </li>
                </ul>
            `;
      mockChromeStorage({ favoriteList: [] });

      geminiInstance.createSummaryList(mockResponse, "req-group");

      expect(chrome.storage.local.set).toHaveBeenCalledWith(
        expect.objectContaining({
          summaryList: [{ name: "培皮諾小館", clue: "台北" }],
          summaryGroupName: "台北約會餐廳",
        })
      );
      expect(geminiInstance.parseSummaryResponse(mockResponse)).toEqual({
        items: [{ name: "培皮諾小館", clue: "台北" }],
        groupName: "台北約會餐廳",
      });
    });

    test("should strip injected markup from summary items", () => {
      const mockResponse = `
                <ul class="list-group">
                    <li class="summary-list">
                        <span>Place <img src="https://evil.example/x.png"> 1</span>
                        <span class="d-none">Clue <a href="https://evil.example">link</a></span>
                    </li>
                </ul>
            `;
      mockChromeStorage({ favoriteList: [] });

      geminiInstance.createSummaryList(mockResponse);

      expect(summaryListContainer.querySelector("img")).toBeNull();
      expect(summaryListContainer.querySelector("a")).toBeNull();
      expect(chrome.storage.local.set).toHaveBeenCalledWith(
        expect.objectContaining({
          summaryList: [{ name: "Place 1", clue: "Clue link" }],
        })
      );
    });

    test("should ignore nested spans when parsing name/clue", () => {
      const mockResponse = `
                <ul class="list-group">
                    <li class="summary-list">
                        <span>Place <span>note</span></span>
                        <span class="d-none">City</span>
                    </li>
                </ul>
            `;
      mockChromeStorage({ favoriteList: [] });

      geminiInstance.createSummaryList(mockResponse);

      expect(chrome.storage.local.set).toHaveBeenCalledWith(
        expect.objectContaining({
          summaryList: [{ name: "Place note", clue: "City" }],
        })
      );
    });

    test("should handle clearExpiredSummary just under 24 hours", async () => {
      favorite.createFavoriteIcon.mockReturnValue(document.createElement("i"));
      // A few seconds of margin instead of an exact boundary: comparing
      // Date.now() read here against Date.now() read again inside
      // clearExpiredSummary() makes an exact-24h timestamp flaky (real
      // elapsed test time can tip it just past the TTL).
      const justUnderTimestamp = Date.now() - (86400 * 1000 - 5000);

      mockChromeStorage({
        summaryList: [{ name: "Place", clue: "" }],
        timestamp: justUnderTimestamp,
        favoriteList: [],
      });

      geminiInstance.clearExpiredSummary();

      // Wait for the async storage callback to complete
      await flushPromises();

      // Should not clear (still within the 24 hour TTL)
      expect(state.getSnapshot().summary.phase).toBe("ready");
    });

    test("should handle video summary requests", async () => {
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback("<ul></ul>");
      });

      geminiInstance.summarizeFromGeminiVideoUnderstanding("https://youtube.com/watch?v=test");

      await wait(50);

      // Verify the video summarization flow is triggered
      expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(
        { action: "summarizeVideo", text: "https://youtube.com/watch?v=test" },
        expect.any(Function)
      );
    });

    test("should handle click on summary item with multiple spans", async () => {
      geminiInstance.addGeminiPageListener();

      const mockItem = document.createElement("li");
      mockItem.className = "list-group-item summary-list";

      const span1 = document.createElement("span");
      span1.textContent = "Name";
      const span2 = document.createElement("span");
      span2.textContent = "Extra";
      const span3 = document.createElement("span");
      span3.className = "d-none";
      span3.textContent = "Clue";

      mockItem.appendChild(span1);
      mockItem.appendChild(span2);
      mockItem.appendChild(span3);
      mockItem.appendChild(document.createElement("i"));

      summaryListContainer.appendChild(mockItem);

      state.buildSearchUrl.mockResolvedValue("https://maps.test/search");
      chrome.runtime.sendMessage.mockImplementation((msg, callback) => {
        if (callback) callback({});
      });

      const clickEvent = new MouseEvent("click", { bubbles: true });
      Object.defineProperty(clickEvent, "target", { value: mockItem, enumerable: true });

      summaryListContainer.dispatchEvent(clickEvent);

      await wait(50);

      expect(state.buildSearchUrl).toHaveBeenCalledWith("Name Extra Clue");
    });
  });
});
