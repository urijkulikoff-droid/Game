/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { BookOpen, Layers, Target, Settings, HelpCircle, Hammer, Compass } from "lucide-react";

export default function SetupInstructions() {
  return (
    <div className="flex flex-col h-full bg-[#0c111d] rounded-2xl border border-[#272f3f] shadow-xl overflow-auto text-slate-300">
      {/* Header bar */}
      <div className="flex items-center justify-between px-5 py-3.5 bg-[#161e2e] border-b border-[#222a3a]">
        <div className="flex items-center space-x-2">
          <BookOpen className="h-5 w-5 text-emerald-400" />
          <span className="font-sans font-medium text-xs uppercase text-slate-300 tracking-wider">
            Руководство по настройке сцены в Unity (URP)
          </span>
        </div>
      </div>

      {/* Guide Content */}
      <div className="p-5.5 space-y-6 text-sm leading-relaxed overflow-auto">
        
        {/* Step 1 */}
        <section className="bg-slate-950/60 p-4 rounded-xl border border-slate-800">
          <div className="flex items-start space-x-3">
            <div className="h-6 w-6 rounded-md bg-emerald-900/40 border border-emerald-600 flex items-center justify-center text-emerald-400 font-mono text-xs font-bold mt-0.5 shrink-0">
              1
            </div>
            <div>
              <h4 className="font-sans font-semibold text-gray-200 flex items-center space-x-2">
                <Layers className="h-4 w-4 text-emerald-400" />
                <span>Настройка тегов и слоев (Tags & Colliders)</span>
              </h4>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Для корректной работы системы столкновений и разрушения кирпичных стен:
              </p>
              <ul className="list-disc pl-5 mt-2 space-y-1.5 text-xs text-slate-400">
                <li>
                  В окне <strong className="text-slate-300">Inspector</strong> выберите <strong className="text-slate-300">Add Tag...</strong> и зарегистрируйте новые теги:
                  <code className="mx-1 px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded text-emerald-300 font-mono">Destructible</code> (для стен) и 
                  <code className="mx-1 px-1.5 py-0.5 bg-slate-900 border border-slate-800 rounded text-emerald-300 font-mono">Projectile</code> (для пуль).
                </li>
                <li>
                  Все разрушаемые кубы/преграды пометьте тегом <code className="text-emerald-400 font-mono">Destructible</code>.
                </li>
                <li>
                  Убедитесь, что на объектах стен установлены компоненты <strong className="text-slate-300">BoxCollider</strong>.
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Step 2 */}
        <section className="bg-slate-950/60 p-4 rounded-xl border border-slate-800">
          <div className="flex items-start space-x-3">
            <div className="h-6 w-6 rounded-md bg-emerald-900/40 border border-emerald-600 flex items-center justify-center text-emerald-400 font-mono text-xs font-bold mt-0.5 shrink-0">
              2
            </div>
            <div>
              <h4 className="font-sans font-semibold text-gray-200 flex items-center space-x-2">
                <Hammer className="h-4 w-4 text-emerald-400" />
                <span>Создание Танка из Примитивов (Player Blueprint)</span>
              </h4>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Сделайте базовый плейсхолдер танка, объединив простые 3D тела:
              </p>
              <ul className="list-decimal pl-5 mt-2 space-y-2 text-xs text-slate-400">
                <li>
                  Создайте пустой игровой объект (GameObject) в корне сцены и назовите его <strong className="text-slate-200">"PlayerTank"</strong>.
                </li>
                <li>
                  Добавьте в дочерние объекты куб <strong className="text-slate-200">Cube</strong> (это будет гусеничный корпус/Chassis). Присвойте масштаб Scale: <code className="text-slate-300 font-mono">(2.2, 1, 2.2)</code>.
                </li>
                <li>
                  Создайте еще один куб или цилиндр и назовите его <strong className="text-slate-200">"Turret"</strong> (Башня). Поместите его по высоте <code className="text-slate-300 font-mono">Y = 0.8</code> и уменьшите масштаб до <code className="text-slate-300 font-mono">(1.2, 0.6, 1.2)</code>.
                </li>
                <li>
                  Создайте вытянутый параллелепипед внутри башни и назовите его <strong className="text-slate-200">"GunBarrel"</strong> (Орудийное дуло), сориентировав его вперед (ось +Z в Unity).
                </li>
                <li>
                  Повесьте на корень <strong className="text-slate-200">"PlayerTank"</strong> скрипт <code className="text-emerald-400 font-mono">PlayerTankController.cs</code>.
                </li>
                <li>
                  Добавьте <strong className="text-slate-300">Rigidbody</strong>: поставьте галочку <strong className="text-slate-300">Is Kinematic = Off</strong>. В разделе Constraints зафиксируйте вращение: <strong className="text-slate-300">Freeze Rotation X & Z</strong> и заморозьте перемещение по высоте <strong className="text-slate-300">Freeze Position Y</strong>.
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Step 3 */}
        <section className="bg-slate-950/60 p-4 rounded-xl border border-slate-800">
          <div className="flex items-start space-x-3">
            <div className="h-6 w-6 rounded-md bg-emerald-900/40 border border-emerald-600 flex items-center justify-center text-emerald-400 font-mono text-xs font-bold mt-0.5 shrink-0">
              3
            </div>
            <div>
              <h4 className="font-sans font-semibold text-gray-200 flex items-center space-x-2">
                <Target className="h-4 w-4 text-emerald-400" />
                <span>Настройка Изометрической Камеры (2.5D Orthographic)</span>
              </h4>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Настройте <strong className="text-slate-200">Main Camera</strong> для получения объемной 2.5D проекции:
              </p>
              <ul className="list-disc pl-5 mt-2 space-y-1.5 text-xs text-slate-400">
                <li>
                  Установите режим камеры <strong className="text-slate-300">Projection: Orthographic</strong> в инспекторе.
                </li>
                <li>
                  Прикрепите скрипт <code className="text-emerald-400 font-mono">IsometricCameraController.cs</code> к главной камере.
                </li>
                <li>
                  Перетащите созданный игровой объект <strong className="text-slate-200">PlayerTank</strong> в инспекторе камеры в слот <strong className="text-emerald-400">Target</strong>.
                </li>
                <li>
                  При старте скрипт автоматически выставит угол поворота <strong className="text-slate-300">X: 30, Y: 45, Z: 0</strong> для идеального 2.5D отображения!
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Step 4 */}
        <section className="bg-slate-950/60 p-4 rounded-xl border border-slate-800">
          <div className="flex items-start space-x-3">
            <div className="h-6 w-6 rounded-md bg-emerald-900/40 border border-emerald-600 flex items-center justify-center text-emerald-400 font-mono text-xs font-bold mt-0.5 shrink-0">
              4
            </div>
            <div>
              <h4 className="font-sans font-semibold text-gray-200 flex items-center space-x-2">
                <Settings className="h-4 w-4 text-emerald-400" />
                <span>Префаб Снаряда и Точка Огня</span>
              </h4>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Нам нужна ссылка, из которой вылетает снаряд при нажатии пробела:
              </p>
              <ul className="list-none pl-1 mt-2 space-y-2 text-xs text-slate-400">
                <li className="flex items-center space-x-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Создайте примитив <strong className="text-slate-300">Sphere</strong> (снаряд). Сделайте Scale равным <code className="text-emerald-400 font-mono">(0.3, 0.3, 0.3)</code>.</span>
                </li>
                <li className="flex items-center space-x-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Прикрепите компонент <code className="text-emerald-400 font-mono">Projectile.cs</code>. Добавьте Rigidbody с <strong className="text-slate-350 font-semibold">Is Gravity = Off</strong>.</span>
                </li>
                <li className="flex items-center space-x-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Перетащите сферу в окно Project (Папка Assets) для генерации префаба <strong className="text-slate-200">Prefab</strong>, затем удалите его со сцены.</span>
                </li>
                <li className="flex items-center space-x-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Внутри <strong className="text-slate-250">GunBarrel</strong> создайте дочерний пустой объект <strong className="text-slate-200">"FirePoint"</strong> и выдвиньте его чуть вперед из дула.</span>
                </li>
                <li className="flex items-center space-x-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Укажите ссылки на префабы в компоненте <strong className="text-slate-300">PlayerTankController</strong>.</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Step 5 */}
        <section className="bg-slate-950/60 p-4 rounded-xl border border-slate-800">
          <div className="flex items-start space-x-3">
            <div className="h-6 w-6 rounded-md bg-emerald-900/40 border border-emerald-600 flex items-center justify-center text-emerald-400 font-mono text-xs font-bold mt-0.5 shrink-0">
              5
            </div>
            <div>
              <h4 className="font-sans font-semibold text-gray-200 flex items-center space-x-2">
                <Hammer className="h-4 w-4 text-emerald-400" />
                <span>Создание Префабов Стен (Brick & Steel Prefabs)</span>
              </h4>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Генератор использует заготовки препретов (Prefabs) для постройки мира:
              </p>
              <ul className="list-decimal pl-5 mt-2 space-y-2 text-xs text-slate-400">
                <li>
                  <strong>Стальная стена (SteelWall):</strong> Создайте обычный <strong className="text-slate-200">Cube XYZ(2, 2, 2)</strong>. Добавьте к нему скрипт <code className="text-emerald-400 font-mono">SteelWall.cs</code> (внутри Wall.cs). Присвойте темно-серый металлический материал. Перетащите в ассеты как префаб.
                </li>
                <li>
                  <strong>Кирпичная стена (BrickWall):</strong> Создайте аналогичный <strong className="text-slate-200">Cube</strong>. Назначьте скрипт <code className="text-emerald-400 font-mono">BrickWall.cs</code>. Присвойте терракотовый материал.
                </li>
                <li>
                  В инспекторе кирпичной стены вы можете указать <strong className="text-slate-300">Cracked Mesh</strong> — уменьшенную или битую форму полигональной сетки куба, на которую скрипт автоматически переключит отображение при первом попадании пули (когда прочность упадет до 1/2)!
                </li>
                <li>
                  Перетащите кирпич в ассеты для создания префаба, затем удалите оба вспомогательных кубика с игровой сцены.
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Step 6 */}
        <section className="bg-slate-950/60 p-4 rounded-xl border border-slate-800">
          <div className="flex items-start space-x-3">
            <div className="h-6 w-6 rounded-md bg-emerald-900/40 border border-emerald-600 flex items-center justify-center text-emerald-400 font-mono text-xs font-bold mt-0.5 shrink-0">
              6
            </div>
            <div>
              <h4 className="font-sans font-semibold text-gray-200 flex items-center space-x-2">
                <Compass className="h-4 w-4 text-emerald-400" />
                <span>Сборка Процедурного Генератора (Level Generator)</span>
              </h4>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Окончательная сборка игрового уровня:
              </p>
              <ul className="list-disc pl-5 mt-2 space-y-1.5 text-xs text-slate-400">
                <li>
                  Создайте пустой объект на сцене и назовите его <strong className="text-slate-200">"LevelGenerator"</strong>. Поместите его в координаты <code className="text-slate-300 font-mono">(0, 0, 0)</code>.
                </li>
                <li>
                  Прикрепите скрипт <code className="text-emerald-400 font-mono">LevelGenerator.cs</code> к этому пустому объекту.
                </li>
                <li>
                  Перетащите ваши префабы в соответствующие слоты инспектора: <code className="text-slate-300 font-mono">steelWallPrefab</code>, <code className="text-slate-300 font-mono">brickWallPrefab</code>, а также префаб игрового танка и земли!
                </li>
                <li>
                  Запустите игру! Скрипт мгновенно разместит сетку блоков, проанализирует связность штаба и респавнов по алгоритму BFS, прорубит гарантированный проезд при тупиках и спавнит танк игрока в безопасном месте.
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Tip section */}
        <div className="bg-emerald-950/30 border border-emerald-900/50 p-4 rounded-xl flex items-start space-x-3 text-xs text-slate-300">
          <HelpCircle className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-emerald-400">Гарантия Проходимости:</span> Благодаря математике BFS-поиска (Breadth-First Search) в Diablo-стиле, вы можете выставлять плотность преград до 40% и быть уверенными, что танк всегда сможет доехать до финиша, минуя тупики!
          </div>
        </div>

      </div>
    </div>
  );
}
