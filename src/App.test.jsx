import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import App from "./App.jsx";
import useFetchPhotos, { REQUEST_TIMEOUT_MS } from "./hooks/useFetchPhotos.js";

const samplePhotos = [
  {
    id: "1",
    author: "Alice Rivera",
    download_url: "https://picsum.photos/id/1/500/500",
  },
  {
    id: "2",
    author: "Bob Chen",
    download_url: "https://picsum.photos/id/2/500/500",
  },
  {
    id: "3",
    author: "Mina Patel",
    download_url: "https://picsum.photos/id/3/500/500",
  },
];

function mockPhotosResponse(photos = samplePhotos) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: vi.fn().mockResolvedValue(photos),
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function createMemoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    clear: () => values.clear(),
  };
}

describe("useFetchPhotos", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("returns loading state, fetches the required endpoint, and returns the photos", async () => {
    const fetchMock = mockPhotosResponse();
    const { result } = renderHook(() => useFetchPhotos());

    expect(result.current.loading).toBe(true);
    expect(result.current.error).toBe(null);

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://picsum.photos/v2/list?limit=30",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(result.current.photos).toEqual(samplePhotos);
    expect(result.current.error).toBe(null);
  });

  it("returns an error and ends loading when the photo service fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 503 }),
    );
    const { result } = renderHook(() => useFetchPhotos());

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.photos).toEqual([]);
    expect(result.current.error).toContain("couldn't load the photographs");
  });

  it("gives up with an error when the photo service never answers", async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal("fetch", vi.fn((_url, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
      })));
      const { result } = renderHook(() => useFetchPhotos());
      await act(() => vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS));

      expect(result.current.loading).toBe(false);
      expect(result.current.error).toContain("couldn't load the photographs");
    } finally {
      vi.useRealTimers();
    }
  });

  it("ignores an older response that arrives after a retry", async () => {
    const respond = [];
    vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => respond.push(resolve))));
    const { result } = renderHook(() => useFetchPhotos());
    act(() => result.current.retry());
    expect(respond).toHaveLength(2);
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);

    await act(async () => respond[1]({ ok: true, json: async () => samplePhotos }));
    await act(async () => respond[0]({ ok: true, json: async () => [] }));

    expect(result.current.photos).toEqual(samplePhotos);
    expect(result.current.loading).toBe(false);
  });

  it("skips records that have no usable id or author", async () => {
    mockPhotosResponse([null, { id: "9" }, samplePhotos[0]]);
    const { result } = renderHook(() => useFetchPhotos());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.photos).toEqual([samplePhotos[0]]);
  });
});

describe("photo gallery", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", createMemoryStorage());
    mockPhotosResponse();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("filters existing photos by author without another API request and clears search", async () => {
    const fetchMock = mockPhotosResponse();
    render(<App />);
    await screen.findByRole("heading", { name: "Alice Rivera" });

    const search = screen.getByRole("searchbox", {
      name: "Search by photographer",
    });
    fireEvent.change(search, { target: { value: "bOB" } });

    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Bob Chen" })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.change(search, { target: { value: "no matching author" } });
    expect(screen.getByRole("heading", { name: "No photographers found" })).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: "Clear search" })[0]);
    expect(screen.getAllByRole("article")).toHaveLength(samplePhotos.length);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("saves a favourite, restores it from localStorage, and removes it when toggled again", async () => {
    const { unmount } = render(<App />);
    await screen.findByRole("heading", { name: "Alice Rivera" });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Add Alice Rivera's photograph to favourites",
      }),
    );

    await waitFor(() => {
      expect(localStorage.getItem("still_gallery_favourites")).toBe('["1"]');
    });

    unmount();
    render(<App />);
    const savedButton = await screen.findByRole("button", {
      name: "Remove Alice Rivera's photograph from favourites",
    });
    expect(savedButton.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(savedButton);
    await waitFor(() => {
      expect(localStorage.getItem("still_gallery_favourites")).toBe("[]");
    });
    expect(
      screen.getByRole("button", {
        name: "Add Alice Rivera's photograph to favourites",
      }).getAttribute("aria-pressed"),
    ).toBe("false");
  });

  it("recovers from a failed request with the Try again button", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    render(<App />);
    const retryButton = await screen.findByRole("button", { name: "Try again" });

    mockPhotosResponse();
    fireEvent.click(retryButton);
    expect(document.activeElement).toBe(screen.getByRole("region", { name: "Photo gallery" }));
    expect(await screen.findAllByRole("article")).toHaveLength(samplePhotos.length);
    expect(screen.queryByRole("alert")).toBe(null);
  });

  it("does not blame the search when the collection itself is empty", async () => {
    mockPhotosResponse([]);
    render(<App />);
    expect(await screen.findByRole("heading", { name: "No photographs yet" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear search" })).toBe(null);
  });

  it("tries the original image, then shows a message when that fails too", async () => {
    render(<App />);
    const image = await screen.findByRole("img", { name: "Photograph by Alice Rivera" });
    fireEvent.error(image);
    expect(image.getAttribute("src")).toBe(samplePhotos[0].download_url);
    fireEvent.error(image);
    expect(screen.queryByRole("img", { name: "Photograph by Alice Rivera" })).toBe(null);
    expect(screen.getByText("Photograph unavailable")).toBeTruthy();
  });

  it("keeps the search field's name while typing and focuses it after clearing", async () => {
    render(<App />);
    await screen.findByRole("heading", { name: "Alice Rivera" });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "nobody" } });

    const search = screen.getByRole("searchbox", { name: "Search by photographer" });
    fireEvent.click(screen.getAllByRole("button", { name: "Clear search" })[1]);
    expect(document.activeElement).toBe(search);
  });

  it("picks up favourites changed in another tab", async () => {
    render(<App />);
    await screen.findByRole("heading", { name: "Alice Rivera" });
    fireEvent(
      window,
      new StorageEvent("storage", { key: "still_gallery_favourites", newValue: '["2"]' }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Add Alice Rivera's photograph to favourites" }),
    );
    await waitFor(() => {
      expect(localStorage.getItem("still_gallery_favourites")).toBe('["2","1"]');
    });
  });
});
