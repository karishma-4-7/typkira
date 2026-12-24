import { useCallback, useEffect, useRef, useState } from 'react';
import {
  POINTS_BY_RANK,
  SKILL_TIERS,
  clearPersonalRecords,
  deleteCustomTrack,
  generateEndlessRound,
  getCarById,
  getRoundTargetWpm,
  loadCustomTracks,
  loadPersonalRecords,
  saveCustomTrack,
  savePersonalRecord,
} from './data/gameConfig';
import {
  ActiveTab,
  CustomTrack,
  GameState,
  LanguageMode,
  PersonalRecord,
  RacerProgress,
  RoundConfig,
  RoundResult,
  SkillTierId,
} from './types/game';
import { soundEngine } from './utils/soundEngine';
import { TopBar } from './components/TopBar';
import { LobbyScreen } from './components/LobbyScreen';
import { RaceHud } from './components/RaceHud';
import { RaceTrackCanvas } from './components/RaceTrackCanvas';
import { TypingConsole } from './components/TypingConsole';
import { RoundSummaryModal } from './components/RoundSummaryModal';
import { OfflineIndicator } from './components/PWAInstallButton';

export default function App() {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [activeTab, setActiveTab] = useState<ActiveTab>('garage');
  const [language, setLanguage] = useState<LanguageMode>('en');
  const [selectedTier, setSelectedTier] = useState<SkillTierId>('beginner');
  const [selectedCarId, setSelectedCarId] = useState<string>('apex-gt');
  const [startingRound, setStartingRound] = useState<number>(1);
  const [currentRoundNumber, setCurrentRoundNumber] = useState<number>(1);
  const [muted, setMuted] = useState<boolean>(false);

  const [customTracks, setCustomTracks] = useState<CustomTrack[]>(() => loadCustomTracks());
  const [selectedCustomTrackId, setSelectedCustomTrackId] = useState<string | null>(null);
  const [activeCustomTrack, setActiveCustomTrack] = useState<CustomTrack | null>(null);
  const [activeRoundConfig, setActiveRoundConfig] = useState<RoundConfig>(() =>
    generateEndlessRound(1, 'beginner', 'en')
  );

  const [passage, setPassage] = useState<string>('');
  const [typedIndex, setTypedIndex] = useState<number>(0);
  const [hasError, setHasError] = useState<boolean>(false);
  const [showKeyGuide, setShowKeyGuide] = useState<boolean>(true);
  const [countdownStep, setCountdownStep] = useState<number>(3);

  const [racers, setRacers] = useState<RacerProgress[]>([]);
  const [roadOffset, setRoadOffset] = useState<number>(0);
  const [liveWpm, setLiveWpm] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [liveAccuracy, setLiveAccuracy] = useState<number>(100);
  const [streak, setStreak] = useState<number>(0);
  const [nitroActive, setNitroActive] = useState<boolean>(false);

  const [roundResults, setRoundResults] = useState<RoundResult[]>([]);
  const [cupPoints, setCupPoints] = useState<number>(0);
  const [records, setRecords] = useState<PersonalRecord[]>(() => loadPersonalRecords());

  // Mutable simulation refs for 60fps loop
  const gameStateRef = useRef<GameState>('TITLE_MENU');
  const raceStartPerfRef = useRef<number>(0);
  const pauseStartPerfRef = useRef<number>(0);
  const totalPausedMsRef = useRef<number>(0);
  const lastFramePerfRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);
  const countdownTimersRef = useRef<number[]>([]);

  const passageCharsRef = useRef<string[]>([]);
  const typedIndexRef = useRef<number>(0);
  const totalKeystrokesRef = useRef<number>(0);
  const correctKeystrokesRef = useRef<number>(0);
  const streakRef = useRef<number>(0);
  const longestStreakRef = useRef<number>(0);
  const peakWpmRef = useRef<number>(0);
  const nitroUntilPerfRef = useRef<number>(0);
  const nitroCountRef = useRef<number>(0);
  const stallUntilPerfRef = useRef<number>(0);
  const racersRef = useRef<RacerProgress[]>([]);
  const finishedOrderRef = useRef<string[]>([]);
  const activeLanguageRef = useRef<LanguageMode>('en');
  const activeCustomTrackRef = useRef<CustomTrack | null>(null);
  const activeRoundRef = useRef<RoundConfig>(activeRoundConfig);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  const clearAllTimers = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    countdownTimersRef.current.forEach((id) => window.clearTimeout(id));
    countdownTimersRef.current = [];
    soundEngine.stopEngine();
  }, []);

  useEffect(() => {
    return () => {
      clearAllTimers();
    };
  }, [clearAllTimers]);

  const tierConfig = SKILL_TIERS[selectedTier];

  const handleToggleMute = () => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
    if (!nextMuted && gameStateRef.current === 'PLAYING') {
      soundEngine.startEngine();
    }
  };

  const persistSessionRecord = useCallback(
    (resultsList: RoundResult[], totalPts: number) => {
      if (resultsList.length === 0) return;
      const highestRound = Math.max(...resultsList.map((r) => r.roundNumber));
      const bestWpmOverall = Math.max(...resultsList.map((r) => r.wpm));
      const avgAcc = Math.round(
        resultsList.reduce((acc, r) => acc + r.accuracy, 0) / resultsList.length
      );
      const updated = savePersonalRecord({
        id: `${Date.now()}`,
        tier: selectedTier,
        language: activeLanguageRef.current,
        carName: getCarById(selectedCarId).name,
        highestRound,
        bestWpm: bestWpmOverall,
        accuracy: avgAcc,
        totalPoints: totalPts,
        dateIso: new Date().toISOString(),
      });
      setRecords(updated);
    },
    [selectedCarId, selectedTier]
  );

  const prepareAndLaunchRound = useCallback(
    (
      roundNum: number,
      tierId: SkillTierId,
      carId: string,
      lang: LanguageMode,
      customTrack: CustomTrack | null,
      resetSession: boolean
    ) => {
      clearAllTimers();

      const tier = SKILL_TIERS[tierId];
      const effectiveLang = customTrack ? customTrack.language : lang;
      const generatedRound = generateEndlessRound(roundNum, tierId, effectiveLang);
      const finalRound: RoundConfig = customTrack
        ? {
            ...generatedRound,
            roundNumber: 1,
            name: customTrack.title,
            dangerLabel: 'CUSTOM',
            passage: customTrack.text,
          }
        : generatedRound;

      const nextPassage = finalRound.passage.trim().normalize('NFC');
      const playerCar = getCarById(carId);

      const initialRacers: RacerProgress[] = [
        {
          id: 'player',
          name: 'YOU',
          isPlayer: true,
          car: playerCar,
          progress: 0,
          currentWpm: 0,
          finishedAtMs: null,
          rank: 1,
          nitroActive: false,
        },
        ...tier.rivals.map((rival, idx) => ({
          id: rival.id,
          name: rival.name,
          isPlayer: false,
          car: getCarById(rival.carId),
          progress: 0,
          currentWpm: 0,
          finishedAtMs: null,
          rank: idx + 2,
          nitroActive: false,
        })),
      ];

      if (resetSession) {
        setRoundResults([]);
        setCupPoints(0);
        setShowKeyGuide(tier.showKeyboardGuideDefault || effectiveLang === 'hi');
      }

      activeLanguageRef.current = effectiveLang;
      activeCustomTrackRef.current = customTrack;
      activeRoundRef.current = finalRound;
      setActiveCustomTrack(customTrack);
      setActiveRoundConfig(finalRound);
      setLanguage(effectiveLang);

      passageCharsRef.current = Array.from(nextPassage);
      typedIndexRef.current = 0;
      totalKeystrokesRef.current = 0;
      correctKeystrokesRef.current = 0;
      streakRef.current = 0;
      longestStreakRef.current = 0;
      peakWpmRef.current = 0;
      nitroUntilPerfRef.current = 0;
      nitroCountRef.current = 0;
      stallUntilPerfRef.current = 0;
      totalPausedMsRef.current = 0;
      finishedOrderRef.current = [];
      racersRef.current = initialRacers;

      setCurrentRoundNumber(roundNum);
      setPassage(nextPassage);
      setTypedIndex(0);
      setHasError(false);
      setLiveWpm(0);
      setElapsedSeconds(0);
      setLiveAccuracy(100);
      setStreak(0);
      setNitroActive(false);
      setRacers(initialRacers);
      setCountdownStep(3);
      setGameState('COUNTDOWN');
      gameStateRef.current = 'COUNTDOWN';

      soundEngine.playCountdownTick(false);
      soundEngine.speak(
        effectiveLang === 'hi'
          ? `राउंड ${roundNum}. तैयार हो जाइए`
          : `Round ${roundNum}. Target ${finalRound.targetWpm} words per minute. Ready!`,
        effectiveLang
      );

      const t1 = window.setTimeout(() => {
        setCountdownStep(2);
        soundEngine.playCountdownTick(false);
      }, 750);

      const t2 = window.setTimeout(() => {
        setCountdownStep(1);
        soundEngine.playCountdownTick(false);
      }, 1500);

      const t3 = window.setTimeout(() => {
        setCountdownStep(0);
        soundEngine.playCountdownTick(true);
        soundEngine.speak(effectiveLang === 'hi' ? 'शुरू!' : 'Go!', effectiveLang);
        const now = performance.now();
        raceStartPerfRef.current = now;
        lastFramePerfRef.current = now;
        setGameState('PLAYING');
        gameStateRef.current = 'PLAYING';
        soundEngine.startEngine();
      }, 2250);

      countdownTimersRef.current = [t1, t2, t3];
    },
    [clearAllTimers]
  );

  // Main 60fps real-time physics & level-matched competitive AI loop
  useEffect(() => {
    if (gameState !== 'PLAYING') {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      return;
    }

    const tier = SKILL_TIERS[selectedTier];
    const roundCfg = activeRoundRef.current;
    const effectiveLang = activeLanguageRef.current;
    const customTrack = activeCustomTrackRef.current;

    const step = (now: number) => {
      if (gameStateRef.current !== 'PLAYING') return;

      const dtMs = Math.min(80, Math.max(4, now - lastFramePerfRef.current));
      lastFramePerfRef.current = now;

      const elapsedRaceMs = Math.max(1, now - raceStartPerfRef.current - totalPausedMsRef.current);
      const effectiveElapsedMinutes = Math.max(elapsedRaceMs, 2500) / 60000;
      const passageLen = Math.max(1, passageCharsRef.current.length);

      // True Real Net WPM = (correctly typed characters / 5) / actual elapsed minutes
      const realNetWpm = Math.round((typedIndexRef.current / 5) / effectiveElapsedMinutes);

      if (elapsedRaceMs >= 3000 && realNetWpm > peakWpmRef.current) {
        peakWpmRef.current = realNetWpm;
      }

      const isNitro = now < nitroUntilPerfRef.current;
      const targetPlayerProgress = Math.min(100, (typedIndexRef.current / passageLen) * 100);
      const currentPlayerProgress = racersRef.current.find((r) => r.isPlayer)?.progress ?? 0;

      const updatedRacers = racersRef.current.map((racer) => {
        if (racer.isPlayer) {
          const nextProgress =
            targetPlayerProgress >= 100
              ? 100
              : racer.progress + (targetPlayerProgress - racer.progress) * Math.min(1, dtMs * 0.018);

          let finishedAt = racer.finishedAtMs;
          if (targetPlayerProgress >= 100 && finishedAt === null) {
            finishedAt = elapsedRaceMs;
            if (!finishedOrderRef.current.includes('player')) {
              finishedOrderRef.current.push('player');
            }
          }

          return {
            ...racer,
            progress: nextProgress,
            currentWpm: realNetWpm,
            finishedAtMs: finishedAt,
            nitroActive: isNitro,
          };
        }

        if (racer.finishedAtMs !== null) {
          return racer;
        }

        const rivalDef = tier.rivals.find((rv) => rv.id === racer.id);
        const anchorWpm = roundCfg.targetWpm * (rivalDef?.offsetMultiplier ?? 1.0);
        const progressRatio = racer.progress / 100;

        // Distinct racing personalities so bots trade positions dynamically
        let styleBias = 1.0;
        if (rivalDef?.style === 'fast-starter') {
          styleBias = progressRatio < 0.35 ? 1.12 : 0.94;
        } else if (rivalDef?.style === 'late-charger') {
          styleBias = progressRatio > 0.62 ? 1.15 : 0.92;
        }

        // Dynamic sinusoidal surge waves so bots surge ahead and pull back realistically
        const waveFactor =
          1 +
          Math.sin(elapsedRaceMs * 0.0017 + (rivalDef?.phaseOffset ?? 0)) *
            (rivalDef?.burstAmplitude ?? 0.18);

        // Competitive slipstream: if player is only slightly ahead (0–10%) and running near round pace,
        // the chasing rival drafts tightly so they battle wheel-to-wheel without unfair teleporting!
        const gapAhead = currentPlayerProgress - racer.progress;
        let slipstreamBoost = 1.0;
        if (gapAhead > 1 && gapAhead < 10 && realNetWpm <= roundCfg.targetWpm * 1.35) {
          slipstreamBoost = 1.08;
        }

        const rivalWpm = Math.max(5, anchorWpm * styleBias * waveFactor * slipstreamBoost);
        const charsPerMs = (rivalWpm * 5) / 60000;
        const progressDelta = ((charsPerMs * dtMs) / passageLen) * 100;
        const nextProgress = Math.min(100, racer.progress + progressDelta);

        let finishedAt: number | null = null;
        if (nextProgress >= 100) {
          finishedAt = elapsedRaceMs;
          if (!finishedOrderRef.current.includes(racer.id)) {
            finishedOrderRef.current.push(racer.id);
          }
        }

        return {
          ...racer,
          progress: nextProgress,
          currentWpm: rivalWpm,
          finishedAtMs: finishedAt,
          nitroActive: waveFactor > 1.1 || (rivalDef?.style === 'late-charger' && progressRatio > 0.68),
        };
      });

      const sorted = [...updatedRacers].sort((a, b) => {
        if (a.finishedAtMs !== null && b.finishedAtMs !== null) {
          return a.finishedAtMs - b.finishedAtMs;
        }
        if (a.finishedAtMs !== null) return -1;
        if (b.finishedAtMs !== null) return 1;
        return b.progress - a.progress;
      });

      const rankedRacers = updatedRacers.map((r) => ({
        ...r,
        rank: sorted.findIndex((s) => s.id === r.id) + 1,
      }));

      racersRef.current = rankedRacers;
      setRacers(rankedRacers);
      setLiveWpm(realNetWpm);
      setElapsedSeconds(elapsedRaceMs / 1000);
      setNitroActive(isNitro);

      const roadSpeed = 0.06 + (realNetWpm / 60) * 0.38 + (isNitro ? 0.24 : 0);
      setRoadOffset((prev) => (prev + dtMs * roadSpeed) % 400);

      soundEngine.updateEngineSpeed(realNetWpm, isNitro);

      const playerDone = rankedRacers.find((r) => r.isPlayer)?.finishedAtMs !== null;
      if (playerDone) {
        soundEngine.stopEngine();

        const finalRank = rankedRacers.find((r) => r.isPlayer)?.rank ?? 1;
        const actualMinutes = elapsedRaceMs / 60000;
        const finalRealWpm = Math.max(1, Math.round((passageLen / 5) / actualMinutes));
        const finalAccuracy =
          totalKeystrokesRef.current > 0
            ? Math.round((correctKeystrokesRef.current / totalKeystrokesRef.current) * 100)
            : 100;
        const basePoints = POINTS_BY_RANK[finalRank - 1] ?? 2;
        const nitroBonus = Math.min(3, nitroCountRef.current);
        const earned = basePoints + nitroBonus;

        const standings = [...rankedRacers].sort((a, b) => a.rank - b.rank);

        const result: RoundResult = {
          roundNumber: roundCfg.roundNumber,
          roundName: roundCfg.name,
          targetWpm: roundCfg.targetWpm,
          language: effectiveLang,
          rank: finalRank,
          pointsEarned: earned,
          wpm: finalRealWpm,
          peakWpm: Math.max(finalRealWpm, peakWpmRef.current),
          accuracy: finalAccuracy,
          timeSeconds: elapsedRaceMs / 1000,
          nitroCount: nitroCountRef.current,
          longestStreak: longestStreakRef.current,
          standings,
        };

        soundEngine.playFinishFanfare(finalRank === 1);
        soundEngine.speak(
          effectiveLang === 'hi'
            ? finalRank === 1
              ? `शानदार! राउंड ${roundCfg.roundNumber} में पहला स्थान!`
              : `राउंड ${roundCfg.roundNumber} पूरा हुआ!`
            : finalRank === 1
            ? `First place in round ${roundCfg.roundNumber}!`
            : `Finished position ${finalRank}.`,
          effectiveLang
        );

        const nextResults = [...roundResults, result];
        const nextCupTotal = cupPoints + earned;
        setRoundResults(nextResults);
        setCupPoints(nextCupTotal);

        if (customTrack) {
          persistSessionRecord(nextResults, nextCupTotal);
        }

        setGameState('ROUND_SUMMARY');
        gameStateRef.current = 'ROUND_SUMMARY';
        return;
      }

      rafIdRef.current = requestAnimationFrame(step);
    };

    lastFramePerfRef.current = performance.now();
    rafIdRef.current = requestAnimationFrame(step);

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [gameState, selectedTier, roundResults, cupPoints, persistSessionRecord]);

  const handleTypeText = useCallback(
    (inputStr: string) => {
      if (gameStateRef.current !== 'PLAYING') return;

      const now = performance.now();
      if (now < stallUntilPerfRef.current) {
        return;
      }

      const chars = Array.from(inputStr.normalize('NFC'));
      for (const char of chars) {
        const target = passageCharsRef.current[typedIndexRef.current];
        if (!target) break;

        totalKeystrokesRef.current += 1;

        if (char === target) {
          correctKeystrokesRef.current += 1;
          typedIndexRef.current += 1;
          streakRef.current += 1;
          if (streakRef.current > longestStreakRef.current) {
            longestStreakRef.current = streakRef.current;
          }

          setTypedIndex(typedIndexRef.current);
          setHasError(false);
          setStreak(streakRef.current);

          const acc = Math.round((correctKeystrokesRef.current / totalKeystrokesRef.current) * 100);
          setLiveAccuracy(acc);

          soundEngine.playKeystroke(streakRef.current);

          const threshold = SKILL_TIERS[selectedTier].nitroComboThreshold;
          if (streakRef.current > 0 && streakRef.current % threshold === 0) {
            nitroUntilPerfRef.current = now + SKILL_TIERS[selectedTier].nitroDurationMs;
            nitroCountRef.current += 1;
            setNitroActive(true);
            soundEngine.playNitro();
            soundEngine.speak(
              activeLanguageRef.current === 'hi' ? 'नाइट्रो बूस्ट!' : 'Nitro boost!',
              activeLanguageRef.current
            );
          }
        } else {
          const nitroShieldActive = now < nitroUntilPerfRef.current;
          if (!nitroShieldActive) {
            streakRef.current = 0;
            setStreak(0);
            stallUntilPerfRef.current = now + SKILL_TIERS[selectedTier].errorPenaltyMs;
          }
          setHasError(true);
          const acc = Math.round((correctKeystrokesRef.current / totalKeystrokesRef.current) * 100);
          setLiveAccuracy(acc);
          soundEngine.playError();
          break;
        }
      }
    },
    [selectedTier]
  );

  const handleTogglePause = () => {
    if (gameState === 'PLAYING') {
      pauseStartPerfRef.current = performance.now();
      soundEngine.stopEngine();
      setGameState('PAUSED');
      gameStateRef.current = 'PAUSED';
    } else if (gameState === 'PAUSED') {
      const pausedDuration = performance.now() - pauseStartPerfRef.current;
      totalPausedMsRef.current += pausedDuration;
      lastFramePerfRef.current = performance.now();
      soundEngine.startEngine();
      setGameState('PLAYING');
      gameStateRef.current = 'PLAYING';
    }
  };

  const handleReturnToGarage = () => {
    clearAllTimers();
    soundEngine.stopVoice();
    if (roundResults.length > 0 && !activeCustomTrack) {
      persistSessionRecord(roundResults, cupPoints);
    }
    setGameState('TITLE_MENU');
    gameStateRef.current = 'TITLE_MENU';
  };

  const handleTopBarQuickAction = () => {
    if (gameState === 'TITLE_MENU') {
      const customTrack = customTracks.find((t) => t.id === selectedCustomTrackId) ?? null;
      prepareAndLaunchRound(
        customTrack ? 1 : startingRound,
        selectedTier,
        selectedCarId,
        language,
        customTrack,
        true
      );
    } else {
      handleReturnToGarage();
    }
  };

  const playerRacer = racers.find((r) => r.isPlayer);
  const playerRank = playerRacer?.rank ?? 1;
  const threshold = tierConfig.nitroComboThreshold;
  const nitroProgressPct = ((streak % threshold) / threshold) * 100;
  const lastResult = roundResults[roundResults.length - 1];
  const nextTargetWpm = getRoundTargetWpm(currentRoundNumber + 1, selectedTier, language);

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
      <TopBar
        gameState={gameState}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        muted={muted}
        onToggleMute={handleToggleMute}
        onQuickAction={handleTopBarQuickAction}
      />

      {gameState === 'TITLE_MENU' ? (
        <LobbyScreen
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          language={language}
          onSelectLanguage={setLanguage}
          selectedTier={selectedTier}
          onSelectTier={(tier) => {
            setSelectedTier(tier);
            setShowKeyGuide(SKILL_TIERS[tier].showKeyboardGuideDefault || language === 'hi');
          }}
          selectedCarId={selectedCarId}
          onSelectCarId={setSelectedCarId}
          startingRound={startingRound}
          onSelectStartingRound={setStartingRound}
          customTracks={customTracks}
          selectedCustomTrackId={selectedCustomTrackId}
          onSelectCustomTrackId={setSelectedCustomTrackId}
          onAddCustomTrack={(title, lang, text) => {
            const newTrack: CustomTrack = {
              id: `custom-${Date.now()}`,
              title,
              language: lang,
              text,
              createdAt: new Date().toISOString(),
            };
            const updated = saveCustomTrack(newTrack);
            setCustomTracks(updated);
            setSelectedCustomTrackId(newTrack.id);
          }}
          onDeleteCustomTrack={(id) => {
            setCustomTracks(deleteCustomTrack(id));
            if (selectedCustomTrackId === id) {
              setSelectedCustomTrackId(null);
            }
          }}
          onStartRace={() => {
            const customTrack = customTracks.find((t) => t.id === selectedCustomTrackId) ?? null;
            prepareAndLaunchRound(
              customTrack ? 1 : startingRound,
              selectedTier,
              selectedCarId,
              language,
              customTrack,
              true
            );
          }}
          onStartCustomTrack={(track) => {
            setSelectedCustomTrackId(track.id);
            prepareAndLaunchRound(1, selectedTier, selectedCarId, track.language, track, true);
          }}
          records={records}
          onClearRecords={() => setRecords(clearPersonalRecords())}
        />
      ) : (
        <main className="max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5 flex-1">
          <RaceHud
            tierConfig={tierConfig}
            roundNumber={currentRoundNumber}
            targetWpm={activeRoundConfig.targetWpm}
            isCustomRace={Boolean(activeCustomTrack)}
            playerRank={playerRank}
            wpm={liveWpm}
            elapsedSeconds={elapsedSeconds}
            accuracy={liveAccuracy}
            streak={streak}
            nitroActive={nitroActive}
            nitroProgressPct={nitroProgressPct}
            cupPoints={cupPoints}
            gameState={gameState}
            onTogglePause={handleTogglePause}
            onRestartRound={() =>
              prepareAndLaunchRound(
                currentRoundNumber,
                selectedTier,
                selectedCarId,
                language,
                activeCustomTrack,
                false
              )
            }
          />

          <RaceTrackCanvas
            racers={racers}
            round={activeRoundConfig}
            gameState={gameState}
            countdownStep={countdownStep}
            roadOffset={roadOffset}
            playerStalled={hasError}
          />

          <TypingConsole
            passage={passage}
            typedIndex={typedIndex}
            hasError={hasError}
            gameState={gameState}
            tierId={selectedTier}
            language={language}
            showKeyGuide={showKeyGuide}
            onToggleKeyGuide={() => setShowKeyGuide((v) => !v)}
            onTypeText={handleTypeText}
          />
        </main>
      )}

      {gameState === 'ROUND_SUMMARY' && lastResult && (
        <RoundSummaryModal
          tierConfig={tierConfig}
          isCustomRace={Boolean(activeCustomTrack)}
          lastResult={lastResult}
          nextTargetWpm={nextTargetWpm}
          totalCupPoints={cupPoints}
          onNextRound={() => {
            prepareAndLaunchRound(
              currentRoundNumber + 1,
              selectedTier,
              selectedCarId,
              language,
              null,
              false
            );
          }}
          onRetryRound={() =>
            prepareAndLaunchRound(
              currentRoundNumber,
              selectedTier,
              selectedCarId,
              language,
              activeCustomTrack,
              false
            )
          }
          onReturnToGarage={handleReturnToGarage}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
