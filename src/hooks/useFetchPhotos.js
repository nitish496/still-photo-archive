import { useCallback, useEffect, useState } from "react";

const PHOTOS_URL = "https://picsum.photos/v2/list?limit=30";
export const REQUEST_TIMEOUT_MS = 15000;

function isPhoto(item) {
  return typeof item?.id === "string" && typeof item.author === "string";
}

export default function useFetchPhotos() {
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((current) => current + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    // Set when the component unmounts or a newer attempt starts, so an old
    // response can never overwrite newer state.
    let ignore = false;
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    async function loadPhotos() {
      try {
        const response = await fetch(PHOTOS_URL, { signal: controller.signal });

        if (!response.ok) {
          throw new Error(`The photo service responded with ${response.status}.`);
        }

        const data = await response.json();
        if (!Array.isArray(data)) {
          throw new Error("The photo service returned an unexpected response.");
        }

        if (!ignore) setPhotos(data.filter(isPhoto));
      } catch {
        if (!ignore) {
          setError("We couldn't load the photographs. Check your connection and try again.");
        }
      } finally {
        clearTimeout(timeoutId);
        if (!ignore) setLoading(false);
      }
    }

    loadPhotos();

    return () => {
      ignore = true;
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [attempt]);

  return { photos, loading, error, retry };
}
