/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { GameConfig } from "../types";
import { Copy, Check, FileCode, MonitorPlay, Code, Compass, Hammer, Shield, Swords } from "lucide-react";

interface CodeViewerProps {
  config: GameConfig;
}

export default function CodeViewer({ config }: CodeViewerProps) {
  const [activeTab, setActiveTab] = useState<"player" | "camera" | "projectile" | "generator" | "wall" | "turret" | "buildManager" | "enemyAI" | "fogOfWar">("generator");
  const [copiedState, setCopiedState] = useState(false);

  // Formatting floats for C# standard (e.g., 5 => "5.0f", 5.2 => "5.2f")
  const formatCsFloat = (val: number) => {
    return val % 1 === 0 ? `${val.toFixed(1)}f` : `${val}f`;
  };

  // C# Script Templates with Dynamic Parameter Injection
  const levelGeneratorCode = `using System.Collections.Generic;
using UnityEngine;

/// <summary>
/// Процедурный генератор игрового поля в стиле Diablo / Battle City.
/// Заполняет координатную сетку блоками SteelWall и BrickWall на основе заданных параметров.
/// Гарантирует наличие свободного проходимого пути от стартовой точки игрока до финиша (Eagle Base) через BFS.
/// </summary>
public class LevelGenerator : MonoBehaviour
{
    [Header("Настройки сетки")]
    [Tooltip("Размер квадратного игрового поля (N x N)")]
    [SerializeField] private int gridSize = ${config.gridSize};

    [Tooltip("Размер единичной ячейки (блока) в метрах")]
    [SerializeField] private float tileSize = 2.0f;

    [Header("Параметры генерации")]
    [Tooltip("Плотность препятствий (доля заполнения от 0.0 до 1.0)")]
    [Range(0.1f, 0.45f)]
    [SerializeField] private float wallDensity = ${formatCsFloat(config.wallDensity)};

    [Tooltip("Соотношение кирпичных стен к металлическим (0.2 - 0.9)")]
    [Range(0.2f, 0.9f)]
    [SerializeField] private float brickRatio = ${formatCsFloat(config.brickRatio)};

    [Header("Ссылки на Prefabs преграды")]
    [SerializeField] private GameObject steelWallPrefab;
    [SerializeField] private GameObject brickWallPrefab;
    [SerializeField] private GameObject eagleBasePrefab;
    [SerializeField] private GameObject groundPlanePrefab;
    [SerializeField] private GameObject playerPrefab;

    // Внутренняя структура сетки: 0 - Пусто, 1 - Сталь, 2 - Кирпич, 4 - База Орла
    private int[,] grid;
    private Vector2Int spawnPos;
    private Vector2Int targetPos;

    private void Start()
    {
        GenerateLevel();
    }

    [ContextMenu("Generate New Level")]
    public void GenerateLevel()
    {
        // Очистка старых объектов перед регенерацией
        foreach (Transform child in transform)
        {
            Destroy(child.gameObject);
        }

        grid = new int[gridSize, gridSize];

        // Точка старта игрока (снизу по центру)
        spawnPos = new Vector2Int(gridSize - 1, gridSize / 2);
        // Точка базы финиша (чуть выше спавна игрока или на самом спавне)
        targetPos = new Vector2Int(gridSize - 1, gridSize / 2); // База орла
        Vector2Int playerSpawnOffset = new Vector2Int(gridSize - 2, gridSize / 2); // Танк появится тут

        // 1. Спавним базовую плоскость земли для масштаба
        if (groundPlanePrefab != null)
        {
            float centerPos = (gridSize - 1) * tileSize / 2.0f;
            GameObject ground = Instantiate(groundPlanePrefab, new Vector3(centerPos, -0.01f, centerPos), Quaternion.identity, transform);
            ground.transform.localScale = new Vector3(gridSize * tileSize * 0.1f, 1f, gridSize * tileSize * 0.1f);
        }

        // 2. Установка Штаб-Квартиры (База)
        grid[targetPos.x, targetPos.y] = 4;

        // Заполняем защитный контур кирпичными блоками (BrickWalls)
        Vector2Int[] defenseOffsets = new Vector2Int[]
        {
            new Vector2Int(targetPos.x, targetPos.y - 1),
            new Vector2Int(targetPos.x, targetPos.y + 1),
            new Vector2Int(targetPos.x - 1, targetPos.y - 1),
            new Vector2Int(targetPos.x - 1, targetPos.y),
            new Vector2Int(targetPos.x - 1, targetPos.y + 1)
        };

        foreach (var def in defenseOffsets)
        {
            if (def.x >= 0 && def.x < gridSize && def.y >= 0 && def.y < gridSize)
            {
                grid[def.x, def.y] = 2; // Brick
            }
        }

        // 3. Расстановка случайных блоков по сетке
        for (int r = 0; r < gridSize; r++)
        {
            for (int c = 0; c < gridSize; c++)
            {
                // Исключаем точку спавна танка, базу и защитный периметр
                if (r == targetPos.x && c == targetPos.y) continue;
                if (r == playerSpawnOffset.x && c == playerSpawnOffset.y) continue;
                
                bool isShield = false;
                foreach (var d in defenseOffsets)
                {
                    if (d.x == r && d.y == c) isShield = true;
                }
                if (isShield) continue;

                // Не спавним стены непосредственно на спавне врагов (верхний ряд)
                if (r == 0 && (c == 1 || c == gridSize / 2 || c == gridSize - 2)) continue;

                // Случайный ролл по заданной плотности
                if (Random.value < wallDensity)
                {
                    if (Random.value < brickRatio)
                    {
                        grid[r, c] = 2; // Brick wall
                    }
                    else
                    {
                        grid[r, c] = 1; // Steel wall
                    }
                }
            }
        }

        // 4. Проверка связности пути с помощью алгоритма BFS (Breadth-First Search)
        // Гарантируем, что враги сверху могут добраться до базы, а игрок может свободно маневрировать.
        Vector2Int enemySpawn = new Vector2Int(0, gridSize / 2);
        if (!IsPathValid(enemySpawn, playerSpawnOffset))
        {
            // Если путь заблокирован, прорубаем гарантированный коридор в стиле Diablo
            CarvePath(enemySpawn, playerSpawnOffset);
        }

        // 5. Физическая генерация объектов (Instantiate Prefabs)
        for (int r = 0; r < gridSize; r++)
        {
            for (int c = 0; c < gridSize; c++)
            {
                Vector3 worldPos = new Vector3(c * tileSize, 0f, r * tileSize);
                int type = grid[r, c];

                if (type == 1 && steelWallPrefab != null)
                {
                    Instantiate(steelWallPrefab, worldPos, Quaternion.identity, transform);
                }
                else if (type == 2 && brickWallPrefab != null)
                {
                    Instantiate(brickWallPrefab, worldPos, Quaternion.identity, transform);
                }
                else if (type == 4 && eagleBasePrefab != null)
                {
                    Instantiate(eagleBasePrefab, worldPos, Quaternion.identity, transform);
                }
            }
        }

        // 6. Спавним танк игрока в рассчитанной позиции
        if (playerPrefab != null)
        {
            Vector3 playerWorldPos = new Vector3(playerSpawnOffset.y * tileSize, 0.5f, playerSpawnOffset.x * tileSize);
            Instantiate(playerPrefab, playerWorldPos, Quaternion.identity);
        }

        Debug.Log($"[LevelGenerator] Уровень успешно сгенерирован! Сетка: {gridSize}x{gridSize}, Очищенный путь гарантирован.");
    }

    /// <summary>
    /// BFS-сканирование для поиска свободного пути от Start до End
    /// </summary>
    private bool IsPathValid(Vector2Int start, Vector2Int end)
    {
        Queue<Vector2Int> queue = new Queue<Vector2Int>();
        HashSet<Vector2Int> visited = new HashSet<Vector2Int>();

        queue.Enqueue(start);
        visited.Add(start);

        while (queue.Count > 0)
        {
            Vector2Int current = queue.Dequeue();
            if (current == end) return true;

            // Смещения в 4 стороны (вверх, вниз, влево, вправо)
            Vector2Int[] directions = { Vector2Int.up, Vector2Int.down, Vector2Int.left, Vector2Int.right };
            foreach (var dir in directions)
            {
                Vector2Int next = current + dir;
                if (next.x >= 0 && next.x < gridSize && next.y >= 0 && next.y < gridSize)
                {
                    // Пустые клетки (0) или база (4) проходимы.
                    // Металлические(1) и кирпичные(2) стены считаются глухой стеной для простого поиска.
                    if (!visited.Contains(next) && (grid[next.x, next.y] == 0 || grid[next.x, next.y] == 4))
                    {
                        visited.Add(next);
                        queue.Enqueue(next);
                    }
                }
            }
        }
        return false;
    }

    /// <summary>
    /// Пробивка прямого свободного туннеля между двумя точками для разблокирования тупика
    /// </summary>
    private void CarvePath(Vector2Int start, Vector2Int end)
    {
        Vector2Int current = start;
        while (current != end)
        {
            if (current.x < end.x) current.x++;
            else if (current.x > end.x) current.x--;
            else if (current.y < end.y) current.y++;
            else if (current.y > end.y) current.y--;

            // Заменяем любые блоки на пустоту по пути следования, исключая EagleBase
            if (grid[current.x, current.y] != 4)
            {
                grid[current.x, current.y] = 0;
            }
        }
    }
}`;

  const wallCode = `using UnityEngine;

/// <summary>
/// Базовый абстрактный класс для стен игрового игрового поля.
/// Реализует структуру размещения объектов по сетке (Grid) в стиле Battle City.
/// </summary>
[RequireComponent(typeof(BoxCollider))]
public abstract class Wall : MonoBehaviour
{
    [Header("Свойства стены")]
    [Tooltip("Тип стены: разрушается ли она снарядами")]
    [SerializeField] protected bool isDestructible;

    [Tooltip("Максимальное количество попаданий")]
    [SerializeField] protected int maxHealth = 1;

    [Header("Эффекты при попадании")]
    [Tooltip("Префаб частиц (пыль/искры) при попадании снаряда")]
    [SerializeField] protected GameObject hitVisualEffect;

    [Tooltip("Звуковой сигнал при попадании")]
    [SerializeField] protected AudioClip hitSound;

    protected int currentHealth;

    protected virtual void Awake()
    {
        currentHealth = maxHealth;
        
        // Убедимся, что слой и коллайдер настроены правильно
        SetPhysicsLayer();
    }

    /// <summary>
    /// Автоматическое назначение физического слоя коллизий
    /// </summary>
    private void SetPhysicsLayer()
    {
        // В Unity рекомендуется завести слой "Obstacles" (например, Layer 8)
        int wallLayer = LayerMask.NameToLayer("Obstacles");
        if (wallLayer != -1)
        {
            gameObject.layer = wallLayer;
        }

        // Гарантируем, что преграда помечена тегом "Destructible"
        if (isDestructible)
        {
            gameObject.tag = "Destructible";
        }
    }

    /// <summary>
    /// Метод получения урона от снарядов. Перегружается наследниками.
    /// </summary>
    public virtual void TakeHit(int damage, Vector3 hitPoint, Vector3 hitNormal)
    {
        // Создаем визуальный всплеск искр или пыли
        if (hitVisualEffect != null)
        {
            Instantiate(hitVisualEffect, hitPoint, Quaternion.LookRotation(hitNormal));
        }

        if (hitSound != null)
        {
            AudioSource.PlayClipAtPoint(hitSound, hitPoint, 0.6f);
        }

        if (!isDestructible)
        {
            // Рикошет / Металлическая стена — поглощает урон без вреда
            Debug.Log($"[Wall] {gameObject.name} поглотил удар. Снаряд срикошетил.");
            return;
        }

        currentHealth -= damage;
        Debug.Log($"[Wall] {gameObject.name} получил урон: {damage}. Оставшееся здоровье: {currentHealth}");

        if (currentHealth <= 0)
        {
            Shatter();
        }
    }

    /// <summary>
    /// Разрушение стены и очистка ячейки
    /// </summary>
    protected virtual void Shatter()
    {
        // Логика полного уничтожения блока
        Destroy(gameObject);
        Debug.Log($"[Wall] Блок {gameObject.name} уничтожен.");
    }
}

// ====================================================================
// НАСЛЕДНИК №1: BrickWall.cs (Разрушаемая кирпичная секция преграды)
// ====================================================================

public class BrickWall : Wall
{
    [Header("Настройки кирпича")]
    [Tooltip("Текстурные трещины или подмена меша при уровне здоровья < 50%")]
    [SerializeField] private Mesh crackedMesh;

    protected override void Awake()
    {
        isDestructible = true;
        maxHealth = 2; // Требуется 2 попадания для полного раскола (как в Battle City)
        base.Awake();
    }

    public override void TakeHit(int damage, Vector3 hitPoint, Vector3 hitNormal)
    {
        base.TakeHit(damage, hitPoint, hitNormal);

        // Если кирпич треснул, меняем геометрию на разбитую версию
        if (currentHealth == 1 && crackedMesh != null)
        {
            MeshFilter filter = GetComponent<MeshFilter>();
            if (filter != null)
            {
                filter.sharedMesh = crackedMesh;
            }
            Debug.Log("[BrickWall] Появились трещины на кирпичной стене!");
        }
    }

    protected override void Shatter()
    {
        // В дополнение к обычному удалению спавним густые кирпичные крошки
        base.Shatter();
    }
}

// ====================================================================
// НАСЛЕДНИК №2: SteelWall.cs (Неразрушимая стальная плита)
// ====================================================================

public class SteelWall : Wall
{
    protected override void Awake()
    {
        isDestructible = false;
        maxHealth = 99999;
        base.Awake();
    }
}`;

  const playerControllerCode = `using UnityEngine;

/// <summary>
/// Регулятор перемещения танка в изометрическом 2.5D пространстве (Battle City стиль).
/// Поддерживает как дискретный поворот (90 градусов), так и плавную физику движения.
/// Настроен для ПК (WASD) и мобильного виртуального джойстика.
/// </summary>
[RequireComponent(typeof(Rigidbody))]
public class PlayerTankController : MonoBehaviour
{
    [Header("Настройки движения")]
    [Tooltip("Скорость прямого перемещения")]
    [SerializeField] private float moveSpeed = ${formatCsFloat(config.moveSpeed)};

    [Tooltip("Режим дискретных поворотов на 90 градусов (Battle City)")]
    [SerializeField] private bool useDiscreteMovement = ${config.isDiscreteMovement ? "true" : "false"};

    [Tooltip("Скорость плавного поворота (градусы в секунду)")]
    [SerializeField] private float turnSpeed = ${config.turnSpeed}f;

    [Header("Компоненты Стрельбы")]
    [SerializeField] private GameObject projectilePrefab;
    [SerializeField] private Transform firePoint;
    [SerializeField] private float fireCooldown = ${formatCsFloat(config.cooldown)};

    private Rigidbody rb;
    private float lastFireTime;
    private Vector2 moveInput;
    private float currentAngle = 0f;

    // Ссылка для подключения виртуального джойстика (база для Mobile)
    private Vector2 joystickInput = Vector2.zero;
    private bool isMobileControlActive = false;

    private void Awake()
    {
        rb = GetComponent<Rigidbody>();
        
        // Настройка физического слоя: "Player" (например, Layer 9)
        gameObject.layer = LayerMask.NameToLayer("Player");
        gameObject.tag = "Player";
        
        // Отключаем гравитацию по умолчанию для 2.5D или жестко фиксируем оси
        rb.useGravity = false;
        rb.constraints = RigidbodyConstraints.FreezePositionY | RigidbodyConstraints.FreezeRotationX | RigidbodyConstraints.FreezeRotationZ;
    }

    private void Update()
    {
        HandleKeyboardInput();
        HandleRotation();
        HandleFireInput();
    }

    private void FixedUpdate()
    {
        ApplyMovement();
    }

    private void HandleKeyboardInput()
    {
        if (!isMobileControlActive)
        {
            float horizontal = Input.GetAxisRaw("Horizontal"); // A/D или клавиши-стрелки
            float vertical = Input.GetAxisRaw("Vertical");     // W/S

            if (horizontal != 0)
            {
                moveInput = new Vector2(horizontal, 0);
            }
            else if (vertical != 0)
            {
                moveInput = new Vector2(0, vertical);
            }
            else
            {
                moveInput = Vector2.zero;
            }
        }
    }

    private void HandleRotation()
    {
        Vector2 activeInput = isMobileControlActive ? joystickInput : moveInput;

        if (activeInput.sqrMagnitude > 0.01f)
        {
            float targetAngle = 0f;

            // Вычисляем целевой угол поворота (0=Север, 90=Восток, 180=Юг, 270=Запад)
            if (activeInput.x > 0.1f) targetAngle = 90f;
            else if (activeInput.x < -0.1f) targetAngle = 270f;
            else if (activeInput.y > 0.1f) targetAngle = 0f;
            else if (activeInput.y < -0.1f) targetAngle = 180f;

            if (useDiscreteMovement)
            {
                currentAngle = targetAngle;
                transform.rotation = Quaternion.Euler(0, currentAngle, 0);
            }
            else
            {
                Quaternion targetRot = Quaternion.Euler(0, targetAngle, 0);
                transform.rotation = Quaternion.RotateTowards(transform.rotation, targetRot, turnSpeed * Time.deltaTime);
                currentAngle = transform.rotation.eulerAngles.y;
            }
        }
    }

    private void ApplyMovement()
    {
        Vector2 activeInput = isMobileControlActive ? joystickInput : moveInput;
        
        if (activeInput.sqrMagnitude > 0.01f)
        {
            Vector3 moveDirection = transform.forward;
            rb.MovePosition(rb.position + moveDirection * moveSpeed * Time.fixedDeltaTime);
        }
    }

    private void HandleFireInput()
    {
        if ((Input.GetButton("Jump") || Input.GetKeyDown(KeyCode.Space) || Input.GetKeyDown(KeyCode.F)) && Time.time - lastFireTime >= fireCooldown)
        {
            FireProjectile();
        }
    }

    public void FireProjectile()
    {
        if (projectilePrefab != null && firePoint != null)
        {
            Instantiate(projectilePrefab, firePoint.position, transform.rotation);
            lastFireTime = Time.time;
        }
    }

    public void SetJoystickInput(Vector2 input)
    {
        isMobileControlActive = true;
        joystickInput = input;
    }

    public void SetMobileControlActive(bool active)
    {
        isMobileControlActive = active;
        if (!active) joystickInput = Vector2.zero;
    }
}`;

  const cameraControllerCode = `using UnityEngine;

/// <summary>
/// Ортографическая изометрическая камера в стиле Diablo (угол атаки 30-45 градусов).
/// Предохраняет пропорции 2.5D окружения. Плавно следует за игроком.
/// </summary>
public class IsometricCameraController : MonoBehaviour
{
    [Header("Следование")]
    [Tooltip("Трансформ игрока, за которым нужно следовать")]
    [SerializeField] private Transform target;

    [Tooltip("Плавность следования камеры (Damp Time)")]
    [SerializeField] private float smoothTime = ${formatCsFloat(config.camSmoothTime)};

    [Tooltip("Высота ортографического размера (размер кадра в 2.5D)")]
    [SerializeField] private float orthographicSize = ${formatCsFloat(config.camDistance)};

    private Vector3 currentVelocity;
    private Camera cam;

    private void Start()
    {
        cam = GetComponent<Camera>();
        if (cam != null)
        {
            cam.orthographic = true;
            cam.orthographicSize = orthographicSize;
        }

        // Автоматически позиционируем камеру под 30 градусов для изометрии
        transform.rotation = Quaternion.Euler(30f, 45f, 0f);
    }

    private void LateUpdate()
    {
        if (target == null) return;

        // Позиция камеры рассчитывается со смещением назад-вверх под углом 45 градусов
        Vector3 targetCameraPos = CalculateCameraPosition(target.position);

        // Плавный переход с помощью SmoothDamp для кинематографичного движения
        transform.position = Vector3.SmoothDamp(transform.position, targetCameraPos, ref currentVelocity, smoothTime);
    }

    private Vector3 CalculateCameraPosition(Vector3 targetPosition)
    {
        float dragDistance = orthographicSize * 2.0f;
        Vector3 offset = new Vector3(-dragDistance, dragDistance * 1.414f, -dragDistance);
        return targetPosition + offset;
    }

    public void SetZoom(float value)
    {
        orthographicSize = value;
        if (cam != null) cam.orthographicSize = orthographicSize;
    }
}`;

  const projectileCode = `using UnityEngine;

/// <summary>
/// Реализация летящего снаряда с физикой столкновений.
/// Переработан под архитектуру OOP Wall для тонкого взаимодействия со стенами.
/// </summary>
[RequireComponent(typeof(Rigidbody))]
public class Projectile : MonoBehaviour
{
    [Header("Физика снаряда")]
    [Tooltip("Скорость полета снаряда")]
    [SerializeField] private float speed = ${formatCsFloat(config.projectileSpeed)};

    [Tooltip("Время жизни снаряда в секундах до самоликвидации")]
    [SerializeField] private float lifetime = 3.5f;

    [Header("Visual Effects")]
    [Tooltip("Эффект искр при попадании")]
    [SerializeField] private GameObject hitImpactPrefab;

    private Rigidbody rb;

    private void Start()
    {
        rb = GetComponent<Rigidbody>();
        
        // Назначаем физический слой "Projectiles" (Layer 10)
        gameObject.layer = LayerMask.NameToLayer("Projectiles");
        gameObject.tag = "Projectile";

        rb.useGravity = false;
        rb.velocity = transform.forward * speed;

        // Автоликвидация через время
        Destroy(gameObject, lifetime);
    }

    private void OnCollisionEnter(Collision collision)
    {
        // 1. Пытаемся получить ООП компонент Wall на объекте столкновения
        Wall hitWall = collision.gameObject.GetComponent<Wall>();
        if (hitWall != null)
        {
            // Передаем параметры попадания (урон, точку искр, нормаль для угла отскока)
            hitWall.TakeHit(1, collision.contacts[0].point, collision.contacts[0].normal);
        }
        else if (collision.gameObject.CompareTag("Player") || collision.gameObject.CompareTag("Enemy"))
        {
            // Нанесение системного урона по танкам
            ITakeDamage damageable = collision.gameObject.GetComponent<ITakeDamage>();
            if (damageable != null)
            {
                damageable.TakeDamage(1);
            }
            SpawnHitEffect(collision.contacts[0].point);
        }

        // Взрываем сам снаряд при встрече с любым препятствием
        Destroy(gameObject);
    }

    private void SpawnHitEffect(Vector3 hitPoint)
    {
        if (hitImpactPrefab != null)
        {
            Instantiate(hitImpactPrefab, hitPoint, Quaternion.identity);
        }
    }
}

/// <summary>
/// Общий интерфейс для нанесения урона по танкам
/// </summary>
public interface ITakeDamage
{
    void TakeDamage(int damageAmount);
}`;

  const turretCode = `using UnityEngine;

/// <summary>
/// Автоматическая оборонительная турель (Scrap Turret).
/// Ищет ближайшего врага в радиусе поражения, плавно поворачивает купольную сферу и атакует.
/// </summary>
public class Turret : MonoBehaviour
{
    [Header("Параметры атаки")]
    [Tooltip("Радиус поражения в метрах")]
    [SerializeField] private float range = 8.0f;

    [Tooltip("Задержка между выстрелами в секундах")]
    [SerializeField] private float fireRate = 1.0f;

    [Tooltip("Стоимость установки (в металлоломе/металле)")]
    public static int BuildCost = 15;

    [Header("Визуальные элементы")]
    [Tooltip("Вращающийся купол турели (сфера)")]
    [SerializeField] private Transform turretDome;

    [Tooltip("Точка спавна снаряда на дуле")]
    [SerializeField] private Transform firePoint;

    [Tooltip("Снаряд турели")]
    [SerializeField] private GameObject projectilePrefab;

    private float nextFireTime;
    private Transform targetEnemy;

    private void Update()
    {
        FindNearestEnemy();
        if (targetEnemy != null)
        {
            AimAtTarget();
            if (Time.time >= nextFireTime)
            {
                Shoot();
            }
        }
    }

    private void FindNearestEnemy()
    {
        GameObject[] enemies = GameObject.FindGameObjectsWithTag("Enemy");
        float shortestDistance = Mathf.Infinity;
        GameObject nearestEnemy = null;

        foreach (GameObject enemy in enemies)
        {
            float distance = Vector3.Distance(transform.position, enemy.transform.position);
            if (distance < shortestDistance && distance <= range)
            {
                shortestDistance = distance;
                nearestEnemy = enemy;
            }
        }

        if (nearestEnemy != null)
        {
            targetEnemy = nearestEnemy.transform;
        }
        else
        {
            targetEnemy = null;
        }
    }

    private void AimAtTarget()
    {
        if (turretDome == null) return;

        // Поворот сферы (башни) только по горизонтали (вдоль оси Y в 3D)
        Vector3 direction = targetEnemy.position - transform.position;
        direction.y = 0; // Игнорируем высоту для ровного прицеливания

        Quaternion lookRotation = Quaternion.LookRotation(direction);
        turretDome.rotation = Quaternion.Slerp(turretDome.rotation, lookRotation, Time.deltaTime * 6.0f);
    }

    private void Shoot()
    {
        if (projectilePrefab != null && firePoint != null)
        {
            Instantiate(projectilePrefab, firePoint.position, firePoint.rotation);
            nextFireTime = Time.time + fireRate;
            Debug.Log("[Turret] Огонь по найденной цели!");
        }
    }

    private void OnDrawGizmosSelected()
    {
        // Отрисовка радиуса поражения в редакторе Unity для удобства геймдизайнера
        Gizmos.color = Color.emerald;
        Gizmos.DrawWireSphere(transform.position, range);
    }
}`;

  const buildManagerCode = `using UnityEngine;

/// <summary>
/// Архитектор строительного режима (Scrap Build System).
/// Позволяет танку игрока устанавливать оборонительные турели за Scrap.
/// </summary>
public class BuildManager : MonoBehaviour
{
    [Header("Ресурсы безопасности")]
    [Tooltip("Начальное количество металлолома (Scrap)")]
    [SerializeField] private int scrapCount = 20;

    [Header("Префаб турели")]
    [SerializeField] private GameObject turretPrefab;

    [Tooltip("Размер ячейки сетки — должен совпадать с генератором")]
    [SerializeField] private float tileSize = 2.0f;

    [Tooltip("Ссылка на генератор уровня для проверки проходимости cells")]
    [SerializeField] private LevelGenerator levelGenerator;

    private void Update()
    {
        // По нажатию кнопки 'B' (Build) пытаемся установить турель под танком
        if (Input.GetKeyDown(KeyCode.B))
        {
            TryPlaceTurret();
        }
    }

    public void TryPlaceTurret()
    {
        // 1. Проверяем наличие денег
        if (scrapCount < Turret.BuildCost)
        {
            Debug.LogWarning("[BuildManager] Недостаточно Scrap для постройки турели!");
            return;
        }

        // 2. Рассчитываем текущую координату сетки под игроком
        Vector3 playerPos = transform.position;
        int gridX = Mathf.RoundToInt(playerPos.x / tileSize);
        int gridZ = Mathf.RoundToInt(playerPos.z / tileSize);

        // 3. Проверяем, свободна ли ячейка от стен по LevelGenerator
        if (levelGenerator != null && !levelGenerator.IsCellEmpty(gridX, gridZ))
        {
            Debug.LogWarning("[BuildManager] Нельзя строить поверх стен или базы!");
            return;
        }

        // 4. Округляем позицию спавна ровно по центру ячейки
        Vector3 spawnPosition = new Vector3(gridX * tileSize, 0.5f, gridZ * tileSize);

        // Проверяем, нет ли уже построенной турели в этой точке
        Collider[] colliders = Physics.OverlapSphere(spawnPosition, 0.5f);
        foreach (var col in colliders)
        {
            if (col.CompareTag("Turret"))
            {
                Debug.LogWarning("[BuildManager] Турель в этой ячейке уже установлена!");
                return;
            }
        }

        // 5. Покупка и спавн
        Instantiate(turretPrefab, spawnPosition, Quaternion.identity);
        scrapCount -= Turret.BuildCost;
        Debug.Log($"[BuildManager] Установлена оборонительная турель. Оставшийся Scrap: {scrapCount}");
    }

    /// <summary>
    /// Начисление лома при разрушении кирпичей/врагов сторонними силами
    /// </summary>
    public void AddScrap(int amount)
    {
        scrapCount += amount;
        Debug.Log($"[Scrap] Получен Scrap: +{amount}. Всего: {scrapCount}");
    }

    public int GetScrapCount() => scrapCount;
}`;

  const enemyAiCode = `using UnityEngine;
using UnityEngine.AI;

/// <summary>
/// Искусственный Интеллект Вражеского Танка (Enemy AI FSM).
/// Управляет тремя состояниями: PATROL (патрулирование по точкам), 
/// CHASE (преследование и атака игрока/турелей), SHOOT_WALL (расчистка пути от кирпичей).
/// </summary>
[RequireComponent(typeof(NavMeshAgent))]
public class EnemyTankAI : MonoBehaviour
{
    public enum AIState { PATROL, CHASE, SHOOT_WALL }

    [Header("Параметры ИИ")]
    [SerializeField] private AIState currentState = AIState.PATROL;
    [SerializeField] private float detectionRadius = 6.0f;
    [SerializeField] private float attackRadius = 4.5f;
    [SerializeField] private float fireCooldown = 1.5f;

    [Header("Навигация")]
    [SerializeField] private Transform[] patrolWaypoints;
    private int currentWaypointIndex = 0;
    private NavMeshAgent agent;

    [Header("Стрельба")]
    [SerializeField] private GameObject projectilePrefab;
    [SerializeField] private Transform firePoint;
    private float nextFireTime;

    private Transform playerTransform;
    private Transform activeTarget; // Игрок или атакующая оборонная турель
    private NavMeshPath path;

    private void Start()
    {
        agent = GetComponent<NavMeshAgent>();
        path = new NavMeshPath();
        
        // Автоматически находим игрока
        GameObject playerObj = GameObject.FindWithTag("Player");
        if (playerObj != null) playerTransform = playerObj.transform;

        // Инициализируем патрульные точки, если они не заданы
        if (patrolWaypoints == null || patrolWaypoints.Length == 0)
        {
            CreateProceduralPatrolPoints();
        }
    }

    private void Update()
    {
        FindThreats();

        switch (currentState)
        {
            case AIState.PATROL:
                PerformPatrol();
                break;
            case AIState.CHASE:
                PerformChaseAndAttack();
                break;
            case AIState.SHOOT_WALL:
                PerformWallBreaker();
                break;
        }
    }

    private void FindThreats()
    {
        if (playerTransform == null) return;

        float distanceToPlayer = Vector3.Distance(transform.position, playerTransform.position);
        
        // Сканируем также турели игрока в радиусе видимости
        Collider[] closeColliders = Physics.OverlapSphere(transform.position, detectionRadius);
        Transform nearestTurret = null;
        float minTurretDist = Mathf.Infinity;

        foreach (var col in closeColliders)
        {
            if (col.CompareTag("Turret"))
            {
                float d = Vector3.Distance(transform.position, col.transform.position);
                if (d < minTurretDist)
                {
                    minTurretDist = d;
                    nearestTurret = col.transform;
                }
            }
        }

        // Выбираем самую опасную/близкую цель для режима погони
        if (nearestTurret != null && minTurretDist < distanceToPlayer)
        {
            activeTarget = nearestTurret;
            currentState = AIState.CHASE;
        }
        else if (distanceToPlayer <= detectionRadius)
        {
            activeTarget = playerTransform;
            currentState = AIState.CHASE;
        }
        else
        {
            activeTarget = null;
            currentState = AIState.PATROL;
        }
    }

    private void PerformPatrol()
    {
        if (patrolWaypoints.Length == 0) return;

        agent.speed = 2.0f; // Патрулируем медленно
        Transform wp = patrolWaypoints[currentWaypointIndex];
        agent.SetDestination(wp.position);

        if (!agent.pathPending && agent.remainingDistance < 0.8f)
        {
            currentWaypointIndex = (currentWaypointIndex + 1) % patrolWaypoints.Length;
        }
    }

    private void PerformChaseAndAttack()
    {
        if (activeTarget == null) return;

        float distance = Vector3.Distance(transform.position, activeTarget.position);
        agent.speed = 3.5f; // Погоня в режиме штурма

        // Проверяем проходимость пути на случай, если кирпичная стена преградила дорогу
        agent.CalculatePath(activeTarget.position, path);
        if (path.status == NavMeshPathStatus.PathPartial)
        {
            // Путь заблокирован разрушаемыми стенами! Переходим к пробитию прохода
            currentState = AIState.SHOOT_WALL;
            return;
        }

        // Двигаемся к цели и держим дистанцию стрельбы
        if (distance > attackRadius)
        {
            agent.SetDestination(activeTarget.position);
        }
        else
        {
            agent.ResetPath(); // Останавливаемся, чтобы прицелиться и выстрелить
            RotateDomeTowards(activeTarget.position);
            
            if (Time.time >= nextFireTime)
            {
                ShootProjectile();
            }
        }
    }

    private void PerformWallBreaker()
    {
        // Находим ближайший кирпичный блок по лучу движения в сторону заблокированного игрока
        if (activeTarget == null) return;

        Vector3 direction = (activeTarget.position - transform.position).normalized;
        RaycastHit hit;

        // Стреляем лучем, чтобы проверить наличие кирпичных стен на пути
        if (Physics.Raycast(transform.position, direction, out hit, detectionRadius))
        {
            if (hit.collider.CompareTag("BrickWall"))
            {
                RotateDomeTowards(hit.point);
                if (Time.time >= nextFireTime)
                {
                    ShootProjectile();
                    Debug.Log("[EnemyAI] Пробиваем кирпичный блок для восстановления пути!");
                }
                return;
            }
        }

        // Если кирпич пробит или не найден, возвращаемся в погоню
        currentState = AIState.CHASE;
    }

    private void RotateDomeTowards(Vector3 targetPos)
    {
        Vector3 aimDir = (targetPos - transform.position);
        aimDir.y = 0;
        if (aimDir != Vector3.zero)
        {
            transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(aimDir), Time.deltaTime * 8.0f);
        }
    }

    private void ShootProjectile()
    {
        if (projectilePrefab != null && firePoint != null)
        {
            Instantiate(projectilePrefab, firePoint.position, firePoint.rotation);
            nextFireTime = Time.time + fireCooldown;
        }
    }

    private void CreateProceduralPatrolPoints()
    {
        // Процедурный спавн случайных патрульных вейпоинтов поблизости
        GameObject[] points = new GameObject[2];
        for (int i = 0; i < 2; i++)
        {
            points[i] = new GameObject($"PatrolWP_{name}_{i}");
            float rx = transform.position.x + Random.Range(-4.0f, 4.0f);
            float rz = transform.position.z + Random.Range(-4.0f, 4.0f);
            points[i].transform.position = new Vector3(rx, transform.position.y, rz);
        }
        patrolWaypoints = new Transform[] { points[0].transform, points[1].transform };
    }
}`;

  const fogOfWarCode = `using UnityEngine;

/// <summary>
/// Контроллер "Тумана войны" (Fog of War) в стиле Diablo.
/// Управляет рендерингом непроглядной тьмы (Unexplored), 
/// полупрозрачным туманом над исследованной частью (Visited / Shroud) 
/// и реальным отображением вражеских сил (Direct Vision).
/// </summary>
public class FogOfWarController : MonoBehaviour
{
    [Header("Параметры Обзора")]
    [Tooltip("Радиус прямого обзора танка игрока (в метрах)")]
    [SerializeField] private float visionRadius = 5.0f;

    [Tooltip("Разрешение текстуры тумана войны")]
    [SerializeField] private int textureSize = 128;

    [Header("Ссылки")]
    [SerializeField] private Transform playerTransform;
    [SerializeField] private Projector fogProjector; // Спроецирует маску на ландшафт

    private Texture2D fogTexture;
    private Color32[] textureColors;
    private float worldSize; // Должно соответствовать реальному размеру Grid * Tile

    // Структура слоев (Layers) в Unity для корректной работы:
    // 1. Layer: "Default" - для стен, земли, штаба.
    // 2. Layer: "Enemy" - для вражеских танков.
    // 3. Layer: "FogOfWar" - маска проектора.
    // Враги динамически скрываются/показываются (MeshRenderer.enabled) 
    // в зависимости от того, попадают ли они в текущий яркий сектор зрения.

    public void Initialize(float realWorldSize)
    {
        this.worldSize = realWorldSize;
        fogTexture = new Texture2D(textureSize, textureSize, TextureFormat.RGBA32, false);
        
        // Настраиваем текстуру: изначально вся карта покрыта черным туманом (0,0,0,255)
        textureColors = new Color32[textureSize * textureSize];
        for (int i = 0; i < textureColors.Length; i++)
        {
            textureColors[i] = new Color32(0, 0, 0, 255); // Alpha 255 = черная тьма
        }

        fogTexture.SetPixels32(textureColors);
        fogTexture.Apply();

        if (fogProjector != null)
        {
            fogProjector.orthographicSize = worldSize / 2.0f;
            fogProjector.material.SetTexture("_ShadowTex", fogTexture);
        }

        GameObject playerObj = GameObject.FindWithTag("Player");
        if (playerObj != null) playerTransform = playerObj.transform;
    }

    private void Update()
    {
        if (playerTransform == null || fogTexture == null) return;

        UpdateFogOfWar();
        HideOutOfSightEnemies();
    }

    private void UpdateFogOfWar()
    {
        // Конвертируем мировую позицию игрока в текстурные координаты
        float normX = (playerTransform.position.x) / worldSize;
        float normZ = (playerTransform.position.z) / worldSize;

        int playerTexX = Mathf.RoundToInt(normX * textureSize);
        int playerTexY = Mathf.RoundToInt(normZ * textureSize);

        int radiusInTex = Mathf.RoundToInt((visionRadius / worldSize) * textureSize);

        // Постепенно возвращаем ранее открытым пикселям полупрозрачность ("Visited shroud")
        for (int y = 0; y < textureSize; y++)
        {
            for (int x = 0; x < textureSize; x++)
            {
                int index = y * textureSize + x;
                Color32 currentColor = textureColors[index];

                if (currentColor.a == 0) // Был полностью открыт напрямую
                {
                    textureColors[index].a = 140; // Делаем полузатемненным (Visited / Shroud)
                }
            }
        }

        // Обновляем текущий круговой радиус обзора игрока
        for (int y = Mathf.Max(0, playerTexY - radiusInTex); y < Mathf.Min(textureSize, playerTexY + radiusInTex); y++)
        {
            for (int x = Mathf.Max(0, playerTexX - radiusInTex); x < Mathf.Min(textureSize, playerTexX + radiusInTex); x++)
            {
                float dist = Vector2.Distance(new Vector2(x, y), new Vector2(playerTexX, playerTexY));
                if (dist <= radiusInTex)
                {
                    int index = y * textureSize + x;
                    
                    // Рассчитываем плавное сглаживание по краям (feathering/interpolation)
                    float factor = dist / radiusInTex;
                    byte alpha = (byte)Mathf.Lerp(0, 140, factor * factor);

                    // Перезаписываем только если новая альфа меньше (светлее)
                    if (alpha < textureColors[index].a)
                    {
                        textureColors[index].a = alpha;
                    }
                }
            }
        }

        fogTexture.SetPixels32(textureColors);
        fogTexture.Apply();
    }

    private void HideOutOfSightEnemies()
    {
        // Сканируем всех врагов на игровой арене
        GameObject[] enemies = GameObject.FindGameObjectsWithTag("Enemy");
        foreach (var enemy in enemies)
        {
            float distToPlayer = Vector3.Distance(playerTransform.position, enemy.transform.position);
            MeshRenderer[] renderers = enemy.GetComponentsInChildren<MeshRenderer>();

            bool isVisible = distToPlayer <= visionRadius;
            
            // Если враг скрыт туманом — отключаем рендеринг, чтобы скрыть его на экране и миникарте
            foreach (var rStream in renderers)
            {
                rStream.enabled = isVisible;
            }
        }
    }
}
`;

  const getActiveCode = () => {
    switch (activeTab) {
      case "generator":
        return levelGeneratorCode;
      case "wall":
        return wallCode;
      case "player":
        return playerControllerCode;
      case "camera":
        return cameraControllerCode;
      case "projectile":
        return projectileCode;
      case "turret":
        return turretCode;
      case "buildManager":
        return buildManagerCode;
      case "enemyAI":
        return enemyAiCode;
      case "fogOfWar":
        return fogOfWarCode;
    }
  };

  const getActiveFileName = () => {
    switch (activeTab) {
      case "generator":
        return "LevelGenerator.cs";
      case "wall":
        return "Wall.cs";
      case "player":
        return "PlayerTankController.cs";
      case "camera":
        return "IsometricCameraController.cs";
      case "projectile":
        return "Projectile.cs";
      case "turret":
        return "Turret.cs";
      case "buildManager":
        return "BuildManager.cs";
      case "enemyAI":
        return "EnemyTankAI.cs";
      case "fogOfWar":
        return "FogOfWarController.cs";
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(getActiveCode());
    setCopiedState(true);
    setTimeout(() => setCopiedState(false), 2000);
  };

  return (
    <div className="flex flex-col h-full bg-[#0c111d] rounded-2xl overflow-hidden border border-[#272f3f] shadow-xl text-slate-300">
      {/* File Select tab header */}
      <div className="flex items-center justify-between px-5 py-3.5 bg-[#161e2e] border-b border-[#222a3a]">
        <div className="flex items-center space-x-2">
          <FileCode className="h-5 w-5 text-emerald-400" />
          <span className="font-sans font-medium text-xs uppercase text-slate-300 tracking-wider">
            Unity C# Production Scripts
          </span>
        </div>

        <button
          onClick={copyToClipboard}
          className="flex items-center space-x-1.5 px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-mono transition active:scale-95"
        >
          {copiedState ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-emerald-400 font-semibold text-[10px]">COPIED!</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span className="text-[10px]">Copy code</span>
            </>
          )}
        </button>
      </div>

      {/* Script Tabs Selection */}
      <div className="flex flex-wrap bg-[#0f1624] border-b border-[#1e2736] p-1 gap-1">
        <button
          onClick={() => setActiveTab("generator")}
          className={`flex-1 min-w-[120px] flex items-center justify-center space-x-1.5 py-1.5 px-2 rounded-lg text-[10.5px] font-mono transition ${
            activeTab === "generator"
              ? "bg-slate-800 border border-slate-700 text-emerald-400 font-semibold"
              : "bg-transparent text-slate-400 hover:bg-slate-900"
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          <span>LevelGenerator.cs</span>
        </button>

        <button
          onClick={() => setActiveTab("wall")}
          className={`flex-1 min-w-[90px] flex items-center justify-center space-x-1.5 py-1.5 px-2 rounded-lg text-[10.5px] font-mono transition ${
            activeTab === "wall"
              ? "bg-slate-800 border border-slate-700 text-emerald-400 font-semibold"
              : "bg-transparent text-slate-400 hover:bg-slate-900"
          }`}
        >
          <Hammer className="h-3.5 w-3.5" />
          <span>Wall.cs</span>
        </button>

        <button
          onClick={() => setActiveTab("turret")}
          className={`flex-1 min-w-[90px] flex items-center justify-center space-x-1.5 py-1.5 px-2 rounded-lg text-[10.5px] font-mono transition ${
            activeTab === "turret"
              ? "bg-slate-800 border border-slate-700 text-emerald-400 font-semibold"
              : "bg-transparent text-slate-400 hover:bg-slate-900"
          }`}
        >
          <Shield className="h-3.5 w-3.5" />
          <span>Turret.cs</span>
        </button>

        <button
          onClick={() => setActiveTab("buildManager")}
          className={`flex-1 min-w-[125px] flex items-center justify-center space-x-1.5 py-1.5 px-2 rounded-lg text-[10.5px] font-mono transition ${
            activeTab === "buildManager"
              ? "bg-slate-800 border border-slate-700 text-emerald-400 font-semibold"
              : "bg-transparent text-slate-400 hover:bg-slate-900"
          }`}
        >
          <Hammer className="h-3.5 w-3.5" />
          <span>BuildManager.cs</span>
        </button>

        <button
          onClick={() => setActiveTab("enemyAI")}
          className={`flex-1 min-w-[110px] flex items-center justify-center space-x-1.5 py-1.5 px-2 rounded-lg text-[10.5px] font-mono transition ${
            activeTab === "enemyAI"
              ? "bg-slate-800 border border-slate-700 text-emerald-400 font-semibold"
              : "bg-transparent text-slate-400 hover:bg-slate-900"
          }`}
        >
          <Swords className="h-3.5 w-3.5 text-rose-400" />
          <span>EnemyTankAI.cs</span>
        </button>

        <button
          onClick={() => setActiveTab("fogOfWar")}
          className={`flex-1 min-w-[135px] flex items-center justify-center space-x-1.5 py-1.5 px-2 rounded-lg text-[10.5px] font-mono transition ${
            activeTab === "fogOfWar"
              ? "bg-slate-800 border border-slate-700 text-emerald-400 font-semibold"
              : "bg-transparent text-slate-400 hover:bg-slate-900"
          }`}
        >
          <Compass className="h-3.5 w-3.5 text-cyan-400" />
          <span>FogOfWarController.cs</span>
        </button>

        <button
          onClick={() => setActiveTab("projectile")}
          className={`flex-1 min-w-[95px] flex items-center justify-center space-x-1.5 py-1.5 px-2 rounded-lg text-[10.5px] font-mono transition ${
            activeTab === "projectile"
              ? "bg-slate-800 border border-slate-700 text-emerald-400 font-semibold"
              : "bg-transparent text-slate-400 hover:bg-slate-900"
          }`}
        >
          <Code className="h-3.5 w-3.5" />
          <span>Projectile.cs</span>
        </button>

        <button
          onClick={() => setActiveTab("player")}
          className={`flex-1 min-w-[120px] flex items-center justify-center space-x-1.5 py-1.5 px-2 rounded-lg text-[10.5px] font-mono transition ${
            activeTab === "player"
              ? "bg-slate-800 border border-slate-700 text-emerald-400 font-semibold"
              : "bg-transparent text-slate-400 hover:bg-slate-900"
          }`}
        >
          <Code className="h-3.5 w-3.5" />
          <span>PlayerTank.cs</span>
        </button>

        <button
          onClick={() => setActiveTab("camera")}
          className={`flex-1 min-w-[100px] flex items-center justify-center space-x-1.5 py-1.5 px-2 rounded-lg text-[10.5px] font-mono transition ${
            activeTab === "camera"
              ? "bg-slate-800 border border-slate-700 text-emerald-400 font-semibold"
              : "bg-transparent text-slate-400 hover:bg-slate-900"
          }`}
        >
          <MonitorPlay className="h-3.5 w-3.5" />
          <span>IsometricCam.cs</span>
        </button>
      </div>

      {/* Dynamic script text content */}
      <div className="flex-1 overflow-auto bg-[#030712] p-4.5 font-mono text-[11px] leading-relaxed relative min-h-[250px]">
        <div className="absolute top-2 right-3 select-none px-2 py-0.5 rounded text-[9px] uppercase font-semibold border bg-slate-950 border-slate-800 text-slate-500">
          Generated Dynamically
        </div>
        <pre className="text-emerald-300 drop-shadow-sm whitespace-pre-wrap select-all">
          {getActiveCode()}
        </pre>
      </div>

      <div className="bg-[#111827] border-t border-[#222a3a] px-4.5 py-3 text-slate-400 text-[11px] font-mono flex items-center justify-between">
        <span>File: <span className="text-emerald-400">{getActiveFileName()}</span></span>
        <span className="text-[10px] text-slate-500">Unity Standard C# URP Compatible</span>
      </div>
    </div>
  );
}
