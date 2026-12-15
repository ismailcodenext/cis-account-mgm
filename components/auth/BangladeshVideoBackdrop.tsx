"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const THREE_CLIP_PLAYLIST = [
  "/videos/bd-1.mp4",
  "/videos/bd-2.mp4",
  "/videos/dhaka-night.mp4",
] as const;

const CLIP_DISPLAY_WINDOW_MS = 13500;
const CROSSFADE_DURATION_MS = 1000;

interface BangladeshVideoBackdropProps {
  videoSources?: string[];
  isPaused?: boolean;
}

export function BangladeshVideoBackdrop({
  isPaused = false,
}: BangladeshVideoBackdropProps) {
  const sources = THREE_CLIP_PLAYLIST;
  const [activeIndex, setActiveIndex] = useState(0);
  const [previousIndex, setPreviousIndex] = useState<number | null>(null);
  const [readySources, setReadySources] = useState<Record<string, boolean>>({});
  const [failedSources, setFailedSources] = useState<Record<string, boolean>>(
    {}
  );
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);

  const validIndices = useMemo(
    () =>
      sources
        .map((src, idx) => (!failedSources[src] ? idx : -1))
        .filter((idx) => idx !== -1),
    [sources, failedSources]
  );

  // Detect already-buffered videos (e.g., browser cache) on mount
  useEffect(() => {
    const preBuffered: Record<string, boolean> = {};
    let hasUpdates = false;
    sources.forEach((src, idx) => {
      const video = videoRefs.current[idx];
      if (video && video.readyState >= 2 && !readySources[src]) {
        preBuffered[src] = true;
        hasUpdates = true;
      }
    });
    if (hasUpdates) {
      setReadySources((prev) => ({ ...prev, ...preBuffered }));
    }
  }, [sources, readySources]);

  // Recover automatically if the currently active clip errors out
  useEffect(() => {
    const activeSrc = sources[activeIndex];
    if (activeSrc && failedSources[activeSrc] && validIndices.length > 0) {
      setActiveIndex(validIndices[0]);
      setPreviousIndex(null);
    }
  }, [activeIndex, sources, failedSources, validIndices]);

  const advanceClip = useCallback((): boolean => {
    if (validIndices.length <= 1) return false;

    const currentPos = validIndices.indexOf(activeIndex);
    const orderedCandidates =
      currentPos === -1
        ? validIndices
        : [
            ...validIndices.slice(currentPos + 1),
            ...validIndices.slice(0, currentPos),
          ];

    // Pick the next clip only once buffered & ready to prevent any black flash
    const nextIndex = orderedCandidates.find((idx) => {
      const src = sources[idx];
      const video = videoRefs.current[idx];
      return (
        Boolean(readySources[src]) ||
        (video !== null && video.readyState >= 2)
      );
    });

    if (nextIndex === undefined || nextIndex === activeIndex) return false;

    // Begin playing the incoming clip right before crossfading opacity in
    const incomingVideo = videoRefs.current[nextIndex];
    if (incomingVideo && !isPaused) {
      incomingVideo.currentTime = 0;
      const playPromise = incomingVideo.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          // Autoplay policy fallback handled gracefully
        });
      }
    }

    setPreviousIndex(activeIndex);
    setActiveIndex(nextIndex);
    return true;
  }, [validIndices, activeIndex, sources, readySources, isPaused]);

  // Calm ~13.5s rotation window (pauses automatically when Pause toggle is active)
  useEffect(() => {
    if (validIndices.length <= 1 || isPaused) return;
    const timer = window.setTimeout(advanceClip, CLIP_DISPLAY_WINDOW_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, validIndices.length, isPaused, advanceClip]);

  // Pause outgoing hidden clip once the 1000ms cross-dissolve finishes
  useEffect(() => {
    if (previousIndex === null) return;
    const cleanupTimer = window.setTimeout(() => {
      const outgoingVideo = videoRefs.current[previousIndex];
      if (
        outgoingVideo &&
        previousIndex !== activeIndex &&
        !outgoingVideo.paused
      ) {
        outgoingVideo.pause();
      }
      setPreviousIndex(null);
    }, CROSSFADE_DURATION_MS + 100);
    return () => window.clearTimeout(cleanupTimer);
  }, [previousIndex, activeIndex]);

  // Synchronize Pause / Play toggle cleanly with active video
  useEffect(() => {
    if (isPaused) {
      videoRefs.current.forEach((video) => {
        if (video && !video.paused) {
          video.pause();
        }
      });
      return;
    }

    const activeVideo = videoRefs.current[activeIndex];
    if (!activeVideo) return;
    if (activeVideo.ended) {
      activeVideo.currentTime = 0;
    }
    const playPromise = activeVideo.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        // Autoplay may be restricted by browser policy; keep clean static navy behind
      });
    }
  }, [activeIndex, isPaused]);

  const singleClip = validIndices.length <= 1;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#030B1F]"
    >
      {sources.map((src, idx) => {
        if (failedSources[src]) return null;
        const isActive = idx === activeIndex;
        const isPrevious = idx === previousIndex;

        return (
          <video
            key={src}
            ref={(el) => {
              videoRefs.current[idx] = el;
            }}
            src={src}
            autoPlay={isActive && !isPaused}
            muted
            loop={singleClip}
            playsInline
            preload="auto"
            onLoadedData={() => {
              setReadySources((prev) =>
                prev[src] ? prev : { ...prev, [src]: true }
              );
            }}
            onCanPlay={() => {
              setReadySources((prev) =>
                prev[src] ? prev : { ...prev, [src]: true }
              );
            }}
            onEnded={() => {
              if (!singleClip && isActive && !isPaused) {
                const switched = advanceClip();
                if (!switched) {
                  const currentVideo = videoRefs.current[idx];
                  if (currentVideo) {
                    currentVideo.currentTime = 0;
                    const p = currentVideo.play();
                    if (p && typeof p.catch === "function") {
                      p.catch(() => {});
                    }
                  }
                }
              }
            }}
            onError={() => {
              setFailedSources((prev) => ({ ...prev, [src]: true }));
            }}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ease-in-out ${
              isActive
                ? "opacity-100 z-[2]"
                : isPrevious
                  ? "opacity-100 z-[1]"
                  : "opacity-0 z-0"
            }`}
          />
        );
      })}

      {/* Translucent CodeNext Blue-Navy Cinematic Scrim Overlay */}
      <div className="absolute inset-0 z-[3] bg-gradient-to-br from-[#030B1F]/65 via-[#071D49]/52 to-[#0B4EA2]/42" />
      <div className="absolute inset-0 z-[4] bg-gradient-to-t from-[#020617]/55 via-transparent to-[#020617]/25" />
    </div>
  );
}
