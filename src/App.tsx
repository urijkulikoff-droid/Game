/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { GameConfig } from "./types";
import GameViewport from "./components/GameViewport";
import CodeViewer from "./components/CodeViewer";
import SetupInstructions from "./components/SetupInstructions";
import DevAssistant from "./components/DevAssistant";
import { Sliders, HelpCircle, Gamepad, Zap, CodeXml, ChevronRight, RefreshCw, AlertCircle } from "lucide-react";

export default function App() {
  // Shared gameplay config state
  const [config, setConfig] = useState<GameConfig>({
    moveSpeed: 5.0,
    turnSpeed: 180,
    isDiscreteMovement: true, // true matches NES Battle City 90-deg lock
    projectileSpeed: 12.0,
    cooldown: 0.5,
    camDistance: 10.0,
    camSmoothTime: 0.15,
    explosionParticleCount: 15,
    gridSize: 15,
    wallDensity: 0.30,
    brickRatio: 0.70,
  });

  // Dynamic feedback stats logged in control room console
  const [consoleLogs, setConsoleLogs] = useState<string[]>([
    "[SYSTEM] Инициализация ядра 2.5D проекта...",
    "[ENGINE] Отрисовка изометрического поля (Orthographic 30°)...",
    "[INPUT] Ожидание ввода. Перемещайте танк с помощью WASD / Стрелок.",
  ]);

  // Handle right pane main tab
  const [activeRightTab, setActiveRightTab] = useState<"code" | "setup" | "consult">("code");

  // Helper to add system logs
  const addLog = (text: string) => {
    const timeStr = new Date().toLocaleTimeString();
    setConsoleLogs((prev) => [`[${timeStr}] ${text}`, ...prev.slice(0, 15)]);
  };

  const handleSliderChange = <K extends keyof GameConfig>(key: K, value: GameConfig[K]) => {
    setConfig((prev) => {
      const next = { ...prev, [key]: value };
      return next;
    });
  };

  const resetConfigToDefaults = () => {
    setConfig({
      moveSpeed: 5.0,
      turnSpeed: 180,
      isDiscreteMovement: true,
      projectileSpeed: 12.0,
      cooldown: 0.5,
      camDistance: 10.0,
      camSmoothTime: 0.15,
      explosionParticleCount: 15,
      gridSize: 15,
      wallDensity: 0.30,
      brickRatio: 0.70,
    });
    addLog("[CONFIG] Сброс всех настроек до дефолтных значений Senior Unity Blueprint.");
  };

  return (
    <div className="min-h-screen bg-[#030712] text-slate-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-white antialiased">
      
      {/* 1. Header Navigation Bar */}
      <header className="border-b border-[#1f293d] bg-[#090d16] px-6 py-4.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0 shadow-md">
        <div>
          <div className="flex items-center space-x-2.5">
            <span className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-mono font-bold tracking-widest px-2.5 py-0.5 rounded-full uppercase">
              Junior To Senior Sandbox
            </span>
            <span className="text-[10px] text-slate-500 font-mono">
              Unity 2023.3 &bull; URP
            </span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white flex items-center space-x-2 mt-1.5 leading-none">
            <span>Танки 2.5D: Прорыв</span>
            <ChevronRight className="h-4 w-4 text-slate-600 shrink-0" />
            <span className="text-slate-400 font-medium text-lg">C# Core Architect</span>
          </h1>
        </div>

        {/* System alerts */}
        <div className="flex flex-wrap gap-2.5 text-xs">
          <div className="bg-[#111827] border border-[#222a3a] px-3.5 py-2.0 rounded-xl flex items-center space-x-2">
            <AlertCircle className="h-4 w-4 text-amber-500 shrink-0" />
            <span className="text-slate-400 font-medium">Угловая Проекция: <strong className="text-white">45&deg; (Isometric)</strong></span>
          </div>
          <button
            onClick={resetConfigToDefaults}
            className="px-3.5 py-2.0 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/80 rounded-xl font-medium tracking-wide flex items-center space-x-1.5 transition active:scale-95 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Сбросить конфиг</span>
          </button>
        </div>
      </header>

      {/* 2. Main Space Grid of sandbox */}
      <main className="flex-1 p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-0">
        
        {/* LEFT COLUMN (lg:cols-6) - Simulator and Parameters */}
        <div className="lg:col-span-6 flex flex-col space-y-6 min-h-0">
          
          {/* Active 2.5D simulator component */}
          <div className="flex-1 min-h-[350px]">
            <GameViewport
              config={config}
              onExplosion={() => {
                const wallTypes = ["Кирпичная секция разрушена", "Снаряд поразил вражеский танк!", "Объект Destructible удален"];
                const pick = wallTypes[Math.floor(Math.random() * wallTypes.length)];
                addLog(`[PHYSICS] Kollider: ${pick}. Триггер обратного вызова URP частиц!`);
              }}
              onShoot={() => addLog(`[WEAPON] Выстрел снарядом со скоростью ${config.projectileSpeed} м/с. Cooldown активен.`)}
            />
          </div>

          {/* Configuration Inspector Sidebar */}
          <div className="bg-[#0c111d] rounded-2xl border border-[#272f3f] p-5 shadow-lg flex flex-col shrink-0">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#222a3a]">
              <div className="flex items-center space-x-2">
                <Sliders className="h-4.5 w-4.5 text-emerald-400" />
                <h3 className="font-sans font-bold text-xs uppercase tracking-wider text-gray-200">
                  Инспектор Физических Параметров
                </h3>
              </div>
              <span className="text-[10px] font-mono text-slate-500">
                Связан с C# Default Values
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-3.5 text-xs">
              
              {/* Parameter 1: Move speed */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center font-mono">
                  <span className="text-slate-400">Скорость танка (Move Speed)</span>
                  <span className="text-emerald-400 font-semibold">{config.moveSpeed.toFixed(1)} m/s</span>
                </div>
                <input
                  type="range"
                  min="2.0"
                  max="10.0"
                  step="0.5"
                  value={config.moveSpeed}
                  onChange={(e) => handleSliderChange("moveSpeed", parseFloat(e.target.value))}
                  className="w-full accent-emerald-500 bg-slate-900 cursor-ew-resize h-1.5 rounded"
                />
              </div>

              {/* Parameter 2: Fire rate */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center font-mono">
                  <span className="text-slate-400">Перезарядка орудия (Fire Cooldown)</span>
                  <span className="text-emerald-400 font-semibold">{config.cooldown.toFixed(2)} c</span>
                </div>
                <input
                  type="range"
                  min="0.10"
                  max="1.50"
                  step="0.05"
                  value={config.cooldown}
                  onChange={(e) => handleSliderChange("cooldown", parseFloat(e.target.value))}
                  className="w-full accent-emerald-500 bg-slate-900 cursor-ew-resize h-1.5 rounded"
                />
              </div>

              {/* Parameter 3: Movement Align */}
              <div className="space-y-1.5">
                <span className="text-slate-400 font-mono block">Манера поворота (Rotation Align)</span>
                <div className="grid grid-cols-2 gap-1.5 mt-0.5">
                  <button
                    onClick={() => {
                      handleSliderChange("isDiscreteMovement", true);
                      addLog("[CONFIG] Управление переключено в РЕТРО режим: строгий шаг поворотов 90°.");
                    }}
                    className={`py-1.5 rounded-lg border text-center transition ${
                      config.isDiscreteMovement
                        ? "bg-emerald-600/10 border-emerald-500 text-emerald-400 font-semibold"
                        : "bg-slate-900/50 border-slate-800 text-slate-500 hover:text-slate-400 hover:bg-slate-900"
                    }`}
                  >
                    Retro 90&deg; Lock
                  </button>
                  <button
                    onClick={() => {
                      handleSliderChange("isDiscreteMovement", false);
                      addLog("[CONFIG] Управление переключено в СВОБОДНЫЙ / плавный режим.");
                    }}
                    className={`py-1.5 rounded-lg border text-center transition ${
                      !config.isDiscreteMovement
                        ? "bg-emerald-600/10 border-emerald-500 text-emerald-400 font-semibold"
                        : "bg-slate-900/50 border-slate-800 text-slate-500 hover:text-slate-400 hover:bg-slate-900"
                    }`}
                  >
                    Плавный ход
                  </button>
                </div>
              </div>

              {/* Parameter 4: Rotation speed */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center font-mono">
                  <span className="text-slate-400">Скорость плавного поворота</span>
                  <span className={`font-semibold ${config.isDiscreteMovement ? "text-slate-600" : "text-emerald-400"}`}>
                    {config.isDiscreteMovement ? "Деактивировано" : `${config.turnSpeed} °/s`}
                  </span>
                </div>
                <input
                  type="range"
                  min="90"
                  max="360"
                  step="30"
                  value={config.turnSpeed}
                  onChange={(e) => handleSliderChange("turnSpeed", parseInt(e.target.value))}
                  disabled={config.isDiscreteMovement}
                  className="w-full accent-emerald-500 bg-slate-900 cursor-ew-resize h-1.5 rounded disabled:opacity-20"
                />
              </div>

              {/* Parameter 5: Projectile Speed */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center font-mono">
                  <span className="text-slate-400">Скорость снаряда (Projectile Speed)</span>
                  <span className="text-emerald-400 font-semibold">{config.projectileSpeed.toFixed(1)} m/s</span>
                </div>
                <input
                  type="range"
                  min="5.0"
                  max="20.0"
                  step="1.0"
                  value={config.projectileSpeed}
                  onChange={(e) => handleSliderChange("projectileSpeed", parseFloat(e.target.value))}
                  className="w-full accent-emerald-500 bg-slate-900 cursor-ew-resize h-1.5 rounded"
                />
              </div>

              {/* Parameter 6: Cam Field Zoom (Distance) */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center font-mono">
                  <span className="text-slate-400">Орто-размер камеры (Cam 2.5D Zoom)</span>
                  <span className="text-emerald-400 font-semibold">{config.camDistance.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min="6.0"
                  max="16.0"
                  step="1.0"
                  value={config.camDistance}
                  onChange={(e) => handleSliderChange("camDistance", parseFloat(e.target.value))}
                  className="w-full accent-emerald-500 bg-slate-900 cursor-ew-resize h-1.5 rounded"
                />
              </div>

              {/* Parameter 7: Cam Smooth Follow */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center font-mono">
                  <span className="text-slate-400">Damping задержка камеры (smoothTime)</span>
                  <span className="text-emerald-400 font-semibold">{config.camSmoothTime.toFixed(2)} c</span>
                </div>
                <input
                  type="range"
                  min="0.02"
                  max="0.50"
                  step="0.01"
                  value={config.camSmoothTime}
                  onChange={(e) => handleSliderChange("camSmoothTime", parseFloat(e.target.value))}
                  className="w-full accent-emerald-500 bg-slate-900 cursor-ew-resize h-1.5 rounded"
                />
              </div>

              {/* Parameter 8: Grid Size */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center font-mono">
                  <span className="text-slate-400">Размер сетки (Grid Size)</span>
                  <span className="text-emerald-400 font-semibold">{config.gridSize} x {config.gridSize}</span>
                </div>
                <input
                  type="range"
                  min="11"
                  max="21"
                  step="2"
                  value={config.gridSize}
                  onChange={(e) => {
                    handleSliderChange("gridSize", parseInt(e.target.value));
                    addLog(`[GENERATOR] Изменен размер процедурного поля на ${e.target.value}x${e.target.value}. Перезапуск генератора...`);
                  }}
                  className="w-full accent-emerald-500 bg-slate-900 cursor-ew-resize h-1.5 rounded"
                />
              </div>

              {/* Parameter 9: Wall Density */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center font-mono">
                  <span className="text-slate-400">Плотность преград (Density)</span>
                  <span className="text-emerald-400 font-semibold">{Math.round(config.wallDensity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.10"
                  max="0.45"
                  step="0.05"
                  value={config.wallDensity}
                  onChange={(e) => {
                    handleSliderChange("wallDensity", parseFloat(e.target.value));
                    addLog(`[GENERATOR] Плотность спавна преград: ${Math.round(parseFloat(e.target.value) * 100)}%.`);
                  }}
                  className="w-full accent-emerald-500 bg-slate-900 cursor-ew-resize h-1.5 rounded"
                />
              </div>

              {/* Parameter 10: Brick Ratio */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center font-mono">
                  <span className="text-slate-400">Материал: Кирпич / Сталь (Ratio)</span>
                  <span className="text-emerald-400 font-semibold">{Math.round(config.brickRatio * 100)}% Brick</span>
                </div>
                <input
                  type="range"
                  min="0.20"
                  max="0.90"
                  step="0.05"
                  value={config.brickRatio}
                  onChange={(e) => {
                    handleSliderChange("brickRatio", parseFloat(e.target.value));
                    addLog(`[GENERATOR] Соотношение BrickWall: ${Math.round(parseFloat(e.target.value) * 100)}% (остальное - SteelWall).`);
                  }}
                  className="w-full accent-emerald-500 bg-slate-900 cursor-ew-resize h-1.5 rounded"
                />
              </div>

              {/* General tip */}
              <div className="space-y-1.5 flex items-end">
                <div className="w-full rounded-lg bg-[#111827] border border-[#222a3a] px-3.5 py-1.5 font-mono text-[10px] text-slate-400 flex items-center space-x-2">
                  <Gamepad className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Для моб. используйте джойстик на левой части экрана!</span>
                </div>
              </div>

            </div>

            {/* Micro logging terminal console */}
            <div className="mt-4 bg-slate-950/80 border border-slate-900 p-2.5 rounded-xl font-mono text-[10px] text-slate-400 h-[65px] overflow-y-auto space-y-1 select-text scrollbar-thin">
              {consoleLogs.map((log, index) => (
                <div key={index} className="truncate">
                  {log}
                </div>
              ))}
            </div>

          </div>

        </div>

        {/* RIGHT COLUMN (lg:cols-6) - Script center, Setups, and AI Helpdesk */}
        <div className="lg:col-span-6 flex flex-col min-h-0">
          
          {/* Main Select Navigation layout tab */}
          <div className="flex border-b border-[#222a3a] bg-[#0c111d] p-1.5 rounded-t-2xl border-t border-x border-[#272f3f] space-x-2 shrink-0">
            <button
              onClick={() => setActiveRightTab("code")}
              className={`flex-1 py-2 px-3.5 rounded-xl text-xs font-sans font-semibold tracking-wide flex items-center justify-center space-x-2 transition ${
                activeRightTab === "code"
                  ? "bg-slate-800 text-white shadow"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
              }`}
            >
              <CodeXml className="h-4 w-4 text-emerald-400" />
              <span>C# Скрипты</span>
            </button>

            <button
              onClick={() => setActiveRightTab("setup")}
              className={`flex-1 py-2 px-3.5 rounded-xl text-xs font-sans font-semibold tracking-wide flex items-center justify-center space-x-2 transition ${
                activeRightTab === "setup"
                  ? "bg-slate-800 text-white shadow"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
              }`}
            >
              <HelpCircle className="h-4 w-4 text-emerald-400" />
              <span>Настройка Сцены Unity</span>
            </button>

            <button
              onClick={() => setActiveRightTab("consult")}
              className={`flex-1 py-2 px-3.5 rounded-xl text-xs font-sans font-semibold tracking-wide flex items-center justify-center space-x-2 transition ${
                activeRightTab === "consult"
                  ? "bg-slate-800 text-white shadow"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
              }`}
            >
              <Zap className="h-4 w-4 text-emerald-400" />
              <span>AI Консультант</span>
            </button>
          </div>

          {/* Active component render area */}
          <div className="flex-1 min-h-[450px] relative">
            {activeRightTab === "code" && <CodeViewer config={config} />}
            {activeRightTab === "setup" && <SetupInstructions />}
            {activeRightTab === "consult" && <DevAssistant />}
          </div>

        </div>

      </main>

      {/* 3. Footer credit block */}
      <footer className="border-t border-[#1f293d] py-3 px-6 bg-[#090d16] text-[10px] font-mono text-slate-500 text-center sm:text-left shrink-0 flex flex-col sm:flex-row justify-between gap-2.5">
        <span>Проект 'Танки 2.5D: Прорыв' - Все права защищены &copy; 2026.</span>
        <span>Разработано лид-архитектором Unity</span>
      </footer>

    </div>
  );
}
