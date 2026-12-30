import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import AboutPage from "./AboutPage";
import AudioInvertPage from "./AudioInvertPage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import JoinAudioPage from "./JoinAudioPage";
import LoudnessPage from "./LoudnessPage";
import Mp3NormalizerPage from "./Mp3NormalizerPage";
import NormalizeAudioPage from "./NormalizeAudioPage";
import PrivacyPage from "./PrivacyPage";
import TermsPage from "./TermsPage";
import VideoNormalizerPage from "./VideoNormalizerPage";
import VoiceNormalizerPage from "./VoiceNormalizerPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/about/": AboutPage,
  "/audio-invert/": AudioInvertPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/join-audio/": JoinAudioPage,
  "/loudness-normalization/": LoudnessPage,
  "/mp3-normalizer/": Mp3NormalizerPage,
  "/normalize-audio/": NormalizeAudioPage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
  "/voice-normalizer/": VoiceNormalizerPage,
  "/video-audio-normalizer/": VideoNormalizerPage,
};

