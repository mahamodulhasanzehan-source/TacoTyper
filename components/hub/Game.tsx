import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { AppId, GameScreen } from '../../types';
import { getUserProfile, saveUsername } from '../../services/firebase';
import type { User } from '../../services/firebase';
import { LoadingScreen } from '../shared/LoadingScreen';
import HubScreen from './HubScreen';
import TacoGame from '../games/taco/TacoGame';
import { getMinigameComponent } from './gameRoutes';

interface GameProps {
  user: User;
  onLogout: () => void;
  customUsername?: string | null;
  onUpdateUsername?: (name: string) => void;
  onGoogleSignIn?: () => Promise<void>;
}

const VALID_APPS: AppId[] = [
  'taco', 'iq', 'mine', 'wordle', 'angle', 'more-less',
  'spelling-bee', 'tic-tac-toe', 'connect-4', 'color-memory',
  'particle-physics', 'fruit-merge', 'checkers', 'dots-and-boxes',
  'snake', 'brick-breaker', 'game-2048', 'ultimate-tictactoe', 'simon',
  'quick-draw', 'finger-sumo', 'pong', 'knife-flip', 'reversi', 'battleship',
  'nim', 'tower-stacker', 'tetris', 'chess', 'reaction-time', 'dead-trigger',
  'doodle-jump', 'flappy-bird',
];

const parseHashRoute = (hashStr: string): { app: AppId; screen: GameScreen } => {
  const clean = hashStr.replace(/^#\/?/, '').toLowerCase().trim();
  if (!clean || clean === 'hub') {
    return { app: 'taco', screen: 'hub' };
  }
  if (clean.startsWith('taco/')) {
    const sub = clean.replace('taco/', '');
    const validScreens: GameScreen[] = [
      'hub', 'start', 'playing', 'speed-test-playing', 'speed-test-result', 'typewriter-playing', 'typewriter-result', 'paused', 'game-over',
    ];
    if (validScreens.includes(sub as GameScreen)) {
      return { app: 'taco', screen: sub as GameScreen };
    }
    return { app: 'taco', screen: 'start' };
  }
  if (clean === 'taco') return { app: 'taco', screen: 'start' };
  if (VALID_APPS.includes(clean as AppId)) {
    return { app: clean as AppId, screen: 'hub' };
  }
  return { app: 'taco', screen: 'hub' };
};

export default function Game({
  user,
  onLogout,
  customUsername: propUsername,
  onUpdateUsername,
  onGoogleSignIn,
}: GameProps) {
  const initialRoute =
    typeof window !== 'undefined' && window.location.hash
      ? parseHashRoute(window.location.hash)
      : { app: 'taco' as AppId, screen: 'hub' as GameScreen };

  const [activeApp, setActiveApp] = useState<AppId>(initialRoute.app);
  const [screen, setScreen] = useState<GameScreen>(initialRoute.screen);
  const [customUsername, setCustomUsername] = useState<string | null>(propUsername || null);

  useEffect(() => {
    if (propUsername !== undefined) {
      setCustomUsername(propUsername);
    }
  }, [propUsername]);

  useEffect(() => {
    const checkUser = async () => {
      if (user.isAnonymous || user.uid.startsWith('guest_')) return;
      const profile = await getUserProfile(user.uid);
      if (profile?.username) {
        setCustomUsername(profile.username);
      }
    };
    checkUser();
  }, [user]);

  const navigateTo = useCallback((app: AppId, scr?: GameScreen, replace = false) => {
    const targetScreen = scr || 'hub';
    const hash = app === 'taco' ? (targetScreen === 'hub' ? '#/hub' : `#/taco/${targetScreen}`) : `#/${app}`;

    if (window.location.hash !== hash) {
      if (replace) {
        window.history.replaceState({ app, screen: targetScreen }, '', hash);
      } else {
        window.history.pushState({ app, screen: targetScreen }, '', hash);
      }
    }
    setActiveApp(app);
    if (scr) setScreen(scr);
  }, []);

  const handleBackToHub = useCallback(() => {
    setActiveApp('taco');
    setScreen('hub');
    if (window.location.hash !== '#/hub') {
      window.history.pushState({ app: 'taco', screen: 'hub' }, '', '#/hub');
    }
  }, []);

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      if (e.state && e.state.app) {
        setActiveApp(e.state.app);
        if (e.state.screen) setScreen(e.state.screen);
      } else {
        const route = parseHashRoute(window.location.hash);
        setActiveApp(route.app);
        setScreen(route.screen);
      }
    };

    const handleHashChange = () => {
      const route = parseHashRoute(window.location.hash);
      setActiveApp(route.app);
      setScreen(route.screen);
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);

    if (!window.location.hash) {
      window.history.replaceState({ app: 'taco', screen: 'hub' }, '', '#/hub');
    }

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  const handleUpdateUsername = async (name: string) => {
    setCustomUsername(name);
    if (onUpdateUsername) onUpdateUsername(name);
    try {
      await saveUsername(user.uid, name);
    } catch (err) {
      console.warn('Could not update username remotely, updated locally:', err);
    }
  };

  const handleLaunchGame = useCallback(
    (appId: AppId) => {
      if (appId === 'taco') {
        navigateTo('taco', 'start');
      } else {
        navigateTo(appId);
      }
    },
    [navigateTo]
  );

  if (activeApp === 'taco') {
    if (screen === 'hub') {
      return (
        <HubScreen
          user={user}
          onLaunchGame={handleLaunchGame}
          onLogout={onLogout}
          username={customUsername}
          onUpdateUsername={handleUpdateUsername}
          onGoogleSignIn={onGoogleSignIn}
        />
      );
    }
    return (
      <TacoGame
        user={user}
        onLogout={onLogout}
        customUsername={customUsername}
        onUpdateUsername={handleUpdateUsername}
        onBackToHub={handleBackToHub}
        initialScreen={screen}
        onScreenChange={(s) => navigateTo('taco', s)}
      />
    );
  }

  const ActiveMinigame = getMinigameComponent(activeApp);

  return (
    <div className="w-screen h-screen flex overflow-hidden bg-black select-none font-sans relative">
      <div className="flex-1 h-full min-w-0 overflow-hidden relative">
        {ActiveMinigame ? (
          <Suspense fallback={<LoadingScreen text="Loading Game..." color="#f4b400" />}>
            <ActiveMinigame
              user={user}
              onBackToHub={handleBackToHub}
              username={customUsername}
              onUpdateUsername={handleUpdateUsername}
              onLogout={onLogout}
            />
          </Suspense>
        ) : (
          <HubScreen
            user={user}
            onLaunchGame={handleLaunchGame}
            onLogout={onLogout}
            username={customUsername}
            onUpdateUsername={handleUpdateUsername}
            onGoogleSignIn={onGoogleSignIn}
          />
        )}
      </div>
    </div>
  );
}
