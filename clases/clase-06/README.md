# Clase 6 · Guía del estudiante y ejercicios

Actualización, salud y reversión con Kubernetes · Nube Intermedio · Semana 3. No necesitas experiencia previa con Kubernetes: vamos paso a paso, y todo corre en tu computador con **minikube**, sin cuenta de nube.

## Antes de empezar

En la Clase 5 cambiaste la versión de Villa Nube en Terraform y el plan dijo `-/+` (reemplazar): el contenedor viejo se apagó **antes** de que el nuevo estuviera listo. Durante ese momento nadie atendía. Y si la versión nueva hubiera venido con un error, todos los usuarios lo habrían visto.

Hoy respondemos dos preguntas que cualquier equipo se hace antes de publicar una versión:

1. **¿Cómo actualizo sin apagar el servicio?**
2. **Si la versión nueva falla, ¿cómo me doy cuenta y cómo vuelvo a la anterior?**

Para eso usamos **Kubernetes**: una plataforma que mantiene varias copias de tu servicio, las reemplaza de a poco y puede volver atrás con un comando. Lo vamos a ver funcionando con Villa Nube y con **cuatro versiones preparadas**, algunas con fallas a propósito.

![Lo que escribes y lo que Kubernetes crea](img/objetos.png)

**Te llevas:** Villa Nube corriendo en Kubernetes con 3 réplicas; una actualización que se detiene sola, otra que tienes que detener tú, y sus reversiones; tu proyecto con una actualización y una reversión registradas; y tu segunda decisión escrita (`ADR-002`).

**Cómo vamos a trabajar.** Primero lo hace el profesor, luego lo haces con él y después en tu proyecto. Al final, la **Mesa del arquitecto**: ¿Kubernetes para todo? ¿Dejarías que una IA decida cuándo revertir? Si algo falla, copia en el chat el comando que escribiste y la primera línea que dice `Error`.

**Alistamiento (antes de la clase)**

- [ ] Hiciste la [guía de instalación de minikube](../../docs/guia-minikube.md) y `bash scripts/verificar-instalacion.sh` termina con `Todo listo para la Clase 6.`
- [ ] Construiste las imágenes: `bash scripts/construir-imagenes.sh` (desde `clases/clase-06`).
- [ ] Tienes la carpeta del curso actualizada: en `estudia-nube`, `git pull`. Debe aparecer `clases/clase-06`.
- [ ] Sabes cuál es la **versión estable** de tu proyecto (lo pedimos al cierre de la Clase 5).
- [ ] Opcional: Platzi M3 · Despliegue y la parte de Kubernetes de M2.

**No pude instalar minikube.** Usa **Codespaces** (crea uno nuevo: el de clases anteriores no trae minikube). Si tampoco funciona, haz la clase con las **salidas guardadas** en `ejercicios/salidas/`: son lo que mostró la terminal en un ensayo real. Cada ejercicio te dice cuál leer. Escribe en tu evidencia «analizado con salidas guardadas»: es válido.

**Las 8 palabras de hoy**

| Palabra | Qué significa | En Villa Nube |
| --- | --- | --- |
| Clúster | Las máquinas donde Kubernetes pone a correr tus contenedores | minikube: un clúster de una sola máquina dentro de tu Docker |
| Pod | La unidad más pequeña: uno o más contenedores que viven y mueren juntos | `villa-nube-7d9f…` con el contenedor `api` |
| Deployment | «Quiero N copias de esta imagen, y así se actualizan» | `villa-nube`: 3 réplicas de `villa-nube:1.0.0` |
| Réplica | Cada copia igual de un pod | 3 réplicas: si una muere, las otras siguen atendiendo |
| Service | Un nombre y una puerta fija que reparte las peticiones entre los pods **listos** | `villa-nube` (para los usuarios) y `villa-nube-db` (para la API) |
| Readiness | La pregunta «¿puedes recibir tráfico?» | `/listo`: ¿la base de datos responde? |
| Liveness | La pregunta «¿estás vivo?» | `/salud`: ¿el proceso responde? |
| Rollout | Una actualización del Deployment, con su historial | `kubectl rollout status`, `history`, `undo` |

**Los comandos de hoy**

| Comando | Qué hace | ¿Cambia algo? |
| --- | --- | --- |
| `kubectl apply -f archivo.yaml` | Crea o actualiza lo que dice el archivo | **Sí** |
| `kubectl get pods` | Lista los pods y si están listos (`1/1`) | No |
| `kubectl describe pod NOMBRE` | Muestra el detalle y los **eventos** de un pod (por qué no está listo) | No |
| `kubectl logs NOMBRE` | Muestra lo que el contenedor escribió | No |
| `kubectl set image deployment/villa-nube api=villa-nube:1.2.0` | Cambia la versión: empieza una actualización | **Sí** |
| `kubectl rollout status deployment/villa-nube` | Espera y dice si la actualización terminó bien | No |
| `kubectl rollout history deployment/villa-nube` | Las versiones por las que ha pasado | No |
| `kubectl rollout undo deployment/villa-nube` | Vuelve a la versión anterior | **Sí** |
| `minikube service villa-nube --url` | Te da la dirección para entrar desde tu computador | No |

**El laboratorio** está en `clases/clase-06` del repositorio del curso, github.com/dlemusg/Estud-IA-Nube-Int. Es un caso inventado: no uses datos personales reales.

| Carpeta | Qué tiene |
| --- | --- |
| `villa-nube/` | La API de Trámites (la misma de la Clase 4) con las cuatro versiones del laboratorio |
| `k8s/` | `01-base-de-datos.yaml` (ya hecho, no se modifica) y `02-villa-nube.yaml` (la API) |
| `scripts/` | Verificar la instalación, construir las imágenes, **observar** quién responde, un despliegue que se revierte solo y el ensayo completo |
| `ejercicios/` | El Deployment para completar, la sonda mal diseñada, el canary, el blue-green, el caso del agente de IA y las **salidas guardadas** |
| `proyectos/` | Los proyectos de práctica en Kubernetes y la plantilla para el tuyo |
| `plantillas/` | El registro de una actualización y su reversión (tu evidencia) |
| `adr/` | El ejemplo `ADR-002` de Villa Nube |

**Las versiones del laboratorio.** Son la misma API con cambios preparados para practicar. En un proyecto real nadie las marca: las fallas llegan solas.

| Versión | Qué trae | Qué pasa |
| --- | --- | --- |
| `1.0.0` | La versión estable | Funciona |
| `1.1.0` | Agrega el «canal de atención» y necesita la variable `CANAL_ATENCION` | Sin esa variable **no queda lista** |
| `1.2.0` | «Mejora» la validación de fechas | Arranca y responde `/salud` y `/listo`… pero **radicar falla** |
| `2.0.0` | Cambia el nombre de una columna en la base de datos | Funciona, pero **volver atrás ya no es tan fácil** (reto) |

## Ejercicio 1 · ¿Arrancó o funciona?

*En parejas · apertura · 5 minutos.*

Una persona de la alcaldía escribe al soporte: *«Publicaron la versión nueva del portal. El contenedor está encendido y Docker dice `healthy`, pero no puedo radicar mi certificado»*.

**Paso 1.** ¿El servicio está caído o no? Escribe tu respuesta en una frase: ______________________

**Paso 2.** Completa la tabla con lo que **sí** sabemos y lo que **no**:

| Lo que sabemos | Lo que NO sabemos todavía |
| --- | --- |
| | |
| | |

**Paso 3.** ¿Qué comprobarías **antes** de decir «la versión nueva funciona»? ______________________

**Paso 4.** En tu proyecto: ¿cuál es tu **versión estable** y cómo la reconoces (etiqueta, `/salud`, otra)? ______________________

## Ejercicio 2 · Sigue conmigo: Villa Nube en Kubernetes

*Individual, al mismo tiempo que el profesor · 15 minutos.* Marca la casilla cuando veas el resultado. Trabajas en la carpeta `clases/clase-06`. Vas a necesitar **dos terminales**.

**Paso 1 · ¿Está encendido el clúster?**

```bash
cd estudia-nube/clases/clase-06
minikube status
kubectl get nodes
```

- [ ] `kubectl get nodes` muestra `minikube   Ready`. Si dice otra cosa: `minikube start`.

**Paso 2 · La base de datos.** Este archivo ya está hecho; solo léelo por encima.

```bash
kubectl apply -f k8s/01-base-de-datos.yaml
kubectl rollout status deployment/villa-nube-db
```

- [ ] Dice `deployment "villa-nube-db" successfully rolled out`. La primera vez tarda porque descarga PostgreSQL.

**Paso 3 · Lee el Deployment antes de aplicarlo.** Abre `k8s/02-villa-nube.yaml` y encuentra:

| Busca | ¿Qué valor tiene? | ¿Qué significa? |
| --- | --- | --- |
| `replicas` | | |
| `image` | | |
| `maxUnavailable` | | |
| `readinessProbe` → `path` | | |
| `livenessProbe` → `path` | | |

**Paso 4 · Aplícalo.**

```bash
kubectl apply -f k8s/02-villa-nube.yaml
kubectl get pods
```

- [ ] Después de unos segundos ves **3 pods** `villa-nube-…` con `READY 1/1` y `STATUS Running`. Si ves `0/1`, espera 15 segundos y repite `kubectl get pods`.

**Paso 5 · Entra al servicio.** En la **terminal 2**:

```bash
minikube service villa-nube --url
```

Copia la dirección que aparece (por ejemplo `http://127.0.0.1:54321`). En Windows y macOS esa terminal se queda «ocupada»: **déjala abierta**. Vuelve a la **terminal 1**:

```bash
export URL=http://127.0.0.1:54321          # pega TU dirección
curl $URL/salud
bash villa-nube/scripts/verificar.sh       # las pruebas de la Clase 3, ahora contra Kubernetes
```

- [ ] `/salud` muestra `"version":"1.0.0"` y un nombre de pod.
- [ ] `verificar.sh` termina con `Resultado: 5 pasaron, 0 fallaron`.

**Paso 6 · ¿Quién te atiende?**

```bash
bash scripts/observar.sh $URL 12
```

- [ ] Ves 12 respuestas `200` de la versión `1.0.0`. Repite `curl $URL/salud` varias veces: el nombre del **pod** cambia. El Service reparte entre las 3 réplicas.

**Paso 7 · Mata un pod.**

```bash
kubectl get pods
kubectl delete pod NOMBRE-DE-UNO-DE-LOS-PODS
kubectl get pods
```

- [ ] Aparece un pod **nuevo** con pocos segundos de edad (`AGE`). Nadie lo creó a mano.

Responde: ¿por qué Kubernetes creó otro? ______________________ (pista: ¿cuántas réplicas pediste?)

> **Para verlo con dibujos:** en otra terminal, `minikube dashboard`. Es opcional. **Sin minikube:** lee `ejercicios/salidas/01-despliegue-inicial.txt` y `02-autorreparacion.txt`.

## Ejercicio 3 · Predice antes de ver: la versión 1.1.0

*En equipos de 3 · práctica guiada · 15 minutos.* Una persona escribe los comandos y comparte pantalla; las otras dos predicen y anotan. Ten `observar.sh` corriendo en una terminal mientras actualizas.

![Actualización gradual: de a un pod](img/rolling.png)

**Antes de actualizar, predigan:** la 1.1.0 necesita `CANAL_ATENCION` y nadie la configuró. Con `maxUnavailable: 0` y la readiness en `/listo`…

| Pregunta | Nuestra predicción | Lo que pasó |
| --- | --- | --- |
| ¿Cuántos pods de 1.1.0 se van a crear? | | |
| ¿Se apagará algún pod de 1.0.0? | | |
| ¿Qué versión verán los usuarios? | | |
| ¿Qué dirá `kubectl rollout status`? | | |

**Ahora sí.** Terminal 1:

```bash
bash scripts/observar.sh $URL          # déjalo corriendo; Ctrl+C para terminar
```

Terminal 3 (o la 1 después de Ctrl+C):

```bash
kubectl set image deployment/villa-nube api=villa-nube:1.1.0
kubectl annotate deployment/villa-nube kubernetes.io/change-cause="1.1.0 · agrega canal de atención" --overwrite
kubectl rollout status deployment/villa-nube
```

Espera. Después de unos 90 segundos, `rollout status` se rinde con `exceeded its progress deadline`.

**Investiguen por qué:**

```bash
kubectl get pods                            # ¿cuál está en 0/1?
kubectl describe pod NOMBRE-DEL-POD-NUEVO   # baja hasta Events: ¿qué dice Readiness probe failed?
kubectl logs NOMBRE-DEL-POD-NUEVO           # ¿qué falta?
```

**Decidan y actúen.** Hay dos caminos: **revertir** (volver a 1.0.0) o **corregir hacia adelante** (darle la configuración que falta). Hoy revertimos:

```bash
kubectl rollout undo deployment/villa-nube
kubectl rollout status deployment/villa-nube
kubectl rollout history deployment/villa-nube
```

Si `undo` muestra un `Warning` sobre `last-applied-configuration`, es normal: avisa que el archivo y el clúster ya no dicen lo mismo (ver los retos).

- [ ] Durante todo el ejercicio, `observar.sh` mostró solo `200 · 1.0.0`.
- [ ] Después del `undo`, quedan 3 pods de 1.0.0 en `1/1`.

**Lo importante:** la **readiness** protegió a los usuarios. El pod nuevo nunca recibió tráfico y Kubernetes no apagó ningún pod viejo.

> **Sin minikube:** `ejercicios/salidas/03-rolling-1.1.0-se-detiene.txt` y `04-reversion-1.1.0.txt`.

## Ejercicio 4 · El error que las sondas no ven: la versión 1.2.0

*Mismos equipos, cambien quién escribe · 15 minutos.*

```bash
kubectl set image deployment/villa-nube api=villa-nube:1.2.0
kubectl annotate deployment/villa-nube kubernetes.io/change-cause="1.2.0 · nueva validación de fechas" --overwrite
kubectl rollout status deployment/villa-nube
```

- [ ] Esta vez dice `successfully rolled out`. Los 3 pods son de 1.2.0 y están `1/1`.

**¿Terminamos?** Comprueben las tres preguntas de salud:

```bash
curl $URL/salud                             # ¿está vivo?
curl $URL/listo                             # ¿puede recibir tráfico?
bash scripts/observar.sh $URL --radicar 8   # ¿funciona para el usuario?
bash villa-nube/scripts/verificar.sh        # la prueba de humo completa
```

![Tres preguntas de salud](img/sondas.png)

| Señal | Resultado | ¿Qué nos dice? |
| --- | --- | --- |
| `rollout status` | | |
| `/salud` | | |
| `/listo` | | |
| Radicar (`--radicar`) | | |
| `verificar.sh` | | |

**Busquen la causa en los registros:**

```bash
kubectl logs -l app=villa-nube --tail=100 | grep -B3 TypeError
```

¿Qué línea explica el error? ______________________

**Decidan con la regla del equipo** (si la actualización no terminó o la operación del usuario falla: detener y revertir) y reviertan:

![Continuar, detener o revertir](img/decision.png)

```bash
kubectl rollout undo deployment/villa-nube
kubectl rollout status deployment/villa-nube
bash villa-nube/scripts/verificar.sh
```

- [ ] `verificar.sh` vuelve a pasar con 1.0.0.

**Para conversar en el equipo:** las sondas de Kubernetes dijeron que todo estaba bien. ¿Quién debió detectar este error, y en qué momento? ______________________

> **Sin minikube:** `ejercicios/salidas/05-1.2.0-error-oculto.txt` y `06-reversion-1.2.0.txt`.

## Ejercicio 5 · Completa el Deployment

*Individual · construcción · 10 minutos.*

Abre `ejercicios/completa-el-deployment.yaml`. Tiene **8 espacios** (`____`) con una pista al lado. Llénalos **sin mirar** `k8s/02-villa-nube.yaml`; úsalo solo si te atascas. Después:

```bash
kubectl apply --dry-run=server -f ejercicios/completa-el-deployment.yaml
```

`--dry-run=server` es como `terraform plan`: Kubernetes revisa el archivo pero **no crea nada**.

- [ ] Dice `deployment.apps/villa-nube-practica created (server dry run)`.

Si sale un error, léelo: casi siempre dice la línea y el campo. Los más comunes están en «Si algo falla», al final de esta guía.

## Ejercicio 6 · ¿Vivo o listo? La sonda mal diseñada

*En equipos · construcción · 15 minutos.* Alguien del equipo propone: *«Hagamos que la liveness revise también la base de datos. Así es más completa»*. ¿Buena idea?

**Primero, con las sondas correctas.** Simulen que la base de datos se cae:

```bash
kubectl scale deployment villa-nube-db --replicas=0
kubectl get pods -w          # mira las columnas READY y RESTARTS por 45 segundos; Ctrl+C para salir
```

| Pregunta | Lo que pasó |
| --- | --- |
| ¿Los pods de la API quedaron `1/1` o `0/1`? | |
| ¿Cuántos reinicios (`RESTARTS`)? | |
| ¿Qué recibe un usuario? (`curl $URL/salud`) | |

Vuelvan a encender la base de datos y esperen a que los pods queden `1/1`:

```bash
kubectl scale deployment villa-nube-db --replicas=1
kubectl get pods -w
```

**Ahora, con la propuesta del compañero.** Abran `ejercicios/sondas/liveness-mal-disenada.yaml` y lean qué cambia. **Predigan** qué pasará con `RESTARTS`: ______________________

```bash
kubectl patch deployment villa-nube --patch-file ejercicios/sondas/liveness-mal-disenada.yaml
kubectl rollout status deployment/villa-nube
kubectl scale deployment villa-nube-db --replicas=0
kubectl get pods -w          # 80 segundos; Ctrl+C para salir
```

| Pregunta | Lo que pasó |
| --- | --- |
| ¿Cuántos reinicios después de 80 segundos? | |
| ¿Reiniciar la API arregla la base de datos? | |
| ¿Qué pasaría con 50 réplicas reiniciándose a la vez contra una base de datos que intenta volver? | |

Dejen todo como estaba:

```bash
kubectl scale deployment villa-nube-db --replicas=1
kubectl rollout undo deployment/villa-nube
kubectl rollout status deployment/villa-nube
```

**Conclusión en una frase:** la liveness debe preguntar ______________________ y la readiness debe preguntar ______________________.

> **Sin minikube:** `ejercicios/salidas/08-sonda-bien-disenada.txt` y `09-sonda-mal-disenada.txt`.

## Ejercicio 7 · Tu proyecto: una actualización y una reversión

*Individual, con apoyo del equipo · construcción · 30 minutos.* Este es tu avance del día.

**Paso 0 · Elige con qué trabajas.**

| Si tienes… | Haz esto |
| --- | --- |
| Tu proyecto con Dockerfile | Copia `proyectos/mi-proyecto.yaml.plantilla` como `proyectos/mi-proyecto.yaml` y reemplaza lo que está en MAYÚSCULAS |
| Un proyecto de práctica (Mercado Raíces, BiciBarrio, Biblioteca La Esquina) | Usa el archivo ya hecho en `proyectos/` |
| Tu proyecto en otra plataforma (Render, Docker, AWS…) | Haz el mismo ejercicio allá: versión estable, cambio, comprobación, reversión. La herramienta no es requisito; las preguntas sí |
| Nada funciona en tu equipo | Usa Villa Nube con 1.2.0 o lee las salidas guardadas, y escribe «simulado» en el registro |

**Paso 1 · Versión estable en Kubernetes.** Ejemplo con Mercado Raíces (cambia el nombre por el tuyo):

```bash
minikube image build -t mercado-raices:1.0.0 ../../proyectos/mercado-raices
kubectl apply --dry-run=server -f proyectos/mercado-raices.yaml
kubectl apply -f proyectos/mercado-raices.yaml
kubectl rollout status deployment/mercado-raices
minikube service mercado-raices --url          # en otra terminal; déjala abierta
```

Comprueba una **operación de usuario** (no solo `/salud`): ______________________

**Paso 2 · Una versión nueva con un cambio visible.** Cambia algo pequeño que se pueda ver (un mensaje, un campo en `/salud`, un texto del sitio). Construye la `1.1.0`:

```bash
minikube image build -t mercado-raices:1.1.0 ../../proyectos/mercado-raices
kubectl set image deployment/mercado-raices app=mercado-raices:1.1.0
kubectl annotate deployment/mercado-raices kubernetes.io/change-cause="1.1.0 · QUÉ CAMBIÉ" --overwrite
kubectl rollout status deployment/mercado-raices
```

> El nombre del contenedor en `set image` es el que dice el archivo después de `- name:` (en los proyectos de práctica es `app`; en Villa Nube es `api`).

**Paso 3 · Comprueba y decide.** ¿La versión nueva funciona para el usuario? ¿Continúas o reviertes? Aunque funcione, **ensaya la reversión**:

```bash
kubectl rollout undo deployment/mercado-raices
kubectl rollout status deployment/mercado-raices
kubectl rollout history deployment/mercado-raices
```

**Paso 4 · Registra.** Copia `plantillas/registro-cambio.md` en tu proyecto y llénalo. Es tu evidencia: estado anterior, cambio, comprobación, decisión, reversión y lo que la reversión **no** devuelve.

**Paso 5 · Que otra persona lo siga (5 minutos).** Intercambia tu registro con alguien del equipo. Esa persona lo lee y responde: ¿qué señal decidió la acción? ¿Qué prueba confirma que volviste? Si no puede responder, ajusta tu registro.

> **Ojo con los datos en memoria.** Mercado Raíces y BiciBarrio guardan los datos en memoria: con 2 réplicas, cada pod tiene su propia lista, y cada actualización la borra. Escríbelo en el punto 5 del registro. ¿Qué necesitarían para tener varias réplicas de verdad?

## Ejercicio 8 · Canary: arriesgar con pocos usuarios

*Demostración del profesor y en equipos si hay tiempo · 10 minutos.*

![Cuatro estrategias de despliegue](img/estrategias.png)

Un **canary** pone la versión nueva a atender solo una parte del tráfico. Si falla, la falla le llega a pocos usuarios.

```bash
kubectl apply -f ejercicios/canary/villa-nube-canary.yaml       # 1 pod de 1.2.0 junto a los 3 de 1.0.0
kubectl get pods -L track
bash scripts/observar.sh $URL --radicar 40
```

| Pregunta | Respuesta |
| --- | --- |
| ¿Qué parte de las peticiones falló? | |
| ¿De qué versión eran las que fallaron? | |
| Si esto hubiera sido un rolling a 1.2.0, ¿qué parte habría fallado? | |

Abortar el canary es borrar su Deployment: el tráfico vuelve al 100 % estable.

```bash
kubectl delete -f ejercicios/canary/villa-nube-canary.yaml
bash scripts/observar.sh $URL --radicar 10
```

> **Sin minikube:** `ejercicios/salidas/07-canary.txt`. El blue-green está en los retos y en `10-blue-green.txt`.

## Ejercicio 9 · Mesa del arquitecto

*En grupos · 25 minutos.* Platzi te enseña **cómo** se usa Kubernetes. Esta mesa es para discutir **cuándo vale la pena, qué cuesta y quién decide**. No hay una respuesta única: gana el mejor argumento.

**Parte A · ¿Kubernetes, un servicio de contenedores o una plataforma? (10 minutos)**

1. **Antes de hablar**, vota en el chat qué usarías en cada caso: **K** (Kubernetes, gestionado como EKS, GKE o AKS), **C** (servicio de contenedores sin clúster, como ECS Fargate o Cloud Run) o **P** (plataforma, como Render o Railway).
2. En tu grupo, defiendan su elección con al menos **tres criterios** de las tarjetas.
3. Una persona hace de **gerente** (pregunta «¿cuánto cuesta y quién lo opera?») y otra de **seguridad** (pregunta «¿quién puede desplegar y cómo volvemos atrás?»).

| Caso | Mi voto | El voto del grupo y su mejor argumento |
| --- | --- | --- |
| **1.** Villa Nube: una API y una base de datos, equipo de tres personas, picos en temporada de impuestos | | |
| **2.** Una empresa de domicilios con 40 servicios, 6 equipos que despliegan varias veces al día | | |
| **3.** Mercado Raíces: una cooperativa sin personal de tecnología que quiere su API en línea este mes | | |

**Tarjetas de criterios:** costo mensual · quién lo opera y de noche · tiempo para empezar · cómo se revierte · dependencia del proveedor · curva de aprendizaje del equipo · lo que pide el negocio.

**Parte B · Revertir sin humanos (10 minutos)**

*El caso real.* El 19 de julio de 2024, CrowdStrike publicó una actualización de **configuración** (no de código) para su sensor de Windows. Llegó a todos los equipos a la vez y más de 8 millones de computadores quedaron reiniciándose en bucle: aeropuertos, bancos y hospitales. Entre sus correcciones, la empresa anunció despliegues por etapas que empiezan con un **canary** y se amplían solo si no hay problemas ([análisis de causa raíz de CrowdStrike](https://www.crowdstrike.com/en-us/blog/channel-file-291-rca-available/)).

En tu grupo: ¿qué del ejercicio 8 habría reducido el daño? ¿Por qué una actualización «de configuración» también necesita canary? ______________________

*El caso del agente.* Abran `ejercicios/agente-ia/propuestas-del-agente.md`. Un agente de IA con acceso a `kubectl` propone seis acciones durante un incidente con la 1.2.0. Para cada una decidan: **la hace sola**, **propone y una persona aprueba**, o **nunca**. Completen la frase: *«Un agente de IA puede revertir automáticamente cuando ______, y siempre debe ______»*.

**Parte C · Tu segunda decisión escrita (5 minutos)**

Copia la plantilla de la Clase 5 (`../clase-05/adr/plantilla-adr.md`) como `docs/adr/ADR-002.md` en tu proyecto y escribe: **¿cómo vas a desplegar y revertir tu proyecto, y por qué?** Mira el ejemplo `adr/ADR-002-ejemplo-villa-nube.md`. Basta con tres opciones, una decisión y dos consecuencias.

## Ejercicio 10 · Exit ticket y preparación para la Clase 7

*Individual · 5 minutos.* Responde en el formulario o por chat privado al profesor.

1. En una frase: ¿qué diferencia hay entre readiness y liveness?
2. La 1.2.0 pasó las sondas pero falló al radicar. ¿Qué la detectó?
3. ¿Qué **no** devuelve un `rollout undo`?
4. ¿Qué fue lo más difícil hoy?

**Antes de la Clase 7**

- [ ] Tu manifiesto (`proyectos/mi-proyecto.yaml` o el de práctica), tu registro de cambio y tu `ADR-002` están en GitHub.
- [ ] En el punto 6 del registro escribiste una **dependencia de red o acceso** que podría hacerte creer que la versión está mala cuando el problema es la conexión.
- [ ] Apaga minikube cuando no lo uses: `minikube stop`.
- [ ] Platzi: avanza en M4 · Redes. Mientras lo ves, piensa: «¿qué partes de mi sistema necesitan ser alcanzables desde internet y cuáles no?».

En la Clase 7 seguimos el recorrido de una petición desde el usuario hasta la base de datos: qué se expone, qué no, y cómo distinguir un fallo de versión de un fallo de conexión.

## Comandos, problemas frecuentes y retos

**Los comandos de Villa Nube, de corrido**

```bash
cd clases/clase-06
bash scripts/construir-imagenes.sh                      # una vez
kubectl apply -f k8s/                                   # base de datos + API
kubectl get pods
minikube service villa-nube --url                       # en otra terminal; déjala abierta
export URL=http://127.0.0.1:PUERTO
bash scripts/observar.sh $URL                           # Ctrl+C para terminar
kubectl set image deployment/villa-nube api=villa-nube:1.2.0
kubectl rollout status deployment/villa-nube
kubectl rollout history deployment/villa-nube
kubectl rollout undo deployment/villa-nube
kubectl delete -f k8s/                                  # borra todo (también los datos)
minikube stop                                           # apaga el clúster
```

**Si algo falla**

| Lo que pasa | Qué revisar |
| --- | --- |
| `The connection to the server ... was refused` | minikube está apagado: `minikube start` |
| El pod dice `ErrImageNeverPull` | La imagen no está **dentro de minikube**: `bash scripts/construir-imagenes.sh` o `minikube image build -t NOMBRE:VERSION CARPETA`. `docker build` no sirve: construye en tu Docker, no en el de minikube |
| El pod dice `CrashLoopBackOff` | El contenedor arranca y se cae. Mira por qué: `kubectl logs NOMBRE --previous` |
| El pod se queda en `0/1` | La readiness falla. `kubectl describe pod NOMBRE` → `Events` dice qué ruta y qué código respondió |
| Los pods de Villa Nube en `0/1` y la base de datos en `Pending` | El disco de la base de datos no se creó. `kubectl get pvc`; si sigue `Pending`, `minikube addons enable storage-provisioner` |
| `minikube service ... --url` no termina | Es normal en Windows y macOS: es un túnel. Copia la dirección y deja esa terminal abierta |
| `curl: (7) Failed to connect` | Cerraste la terminal del túnel, o la URL cambió (cambia si borras y creas el Service). Vuelve a pedirla |
| `error: unable to find container named "app"` en `set image` | El nombre del contenedor es otro. Míralo en el archivo, después de `- name:` |
| `field is immutable` al aplicar | Cambiaste el `selector` de un Deployment que ya existe. Bórralo (`kubectl delete -f archivo.yaml`) y créalo de nuevo |
| `error: no rollout history found` o `undo` no hace nada | No hay versión anterior: solo has tenido una |
| La terminal dice `export: command not found` | Estás en PowerShell. Usa Git Bash, o en PowerShell: `$env:URL="http://..."` |
| Todo va muy lento o se congela | Poca memoria. Cierra programas, `minikube stop` y `minikube start --memory=2048`, o usa Codespaces |

**Retos opcionales, si terminas antes**

- **Blue-green.** Sigue los comentarios de `ejercicios/blue-green/azul-verde.yaml`: dos entornos completos y un Service que cambia de uno a otro con `kubectl patch`. ¿Cuánto tarda la reversión? ¿Cuánto cuesta tener dos entornos encendidos?
- **Un despliegue que se revierte solo.** `bash scripts/desplegar-con-reversion.sh 1.2.0` (con `URL` definida). Lee el script: es lo que haría un pipeline de entrega continua. ¿Qué señales usa? ¿Qué le falta?
- **Corrige hacia adelante.** En vez de revertir la 1.1.0, dale su configuración: `kubectl set env deployment/villa-nube CANAL_ATENCION=ventanilla-virtual`. ¿Termina la actualización? ¿Cuándo conviene corregir en lugar de revertir?
- **Los datos no se revierten.** `bash scripts/construir-imagenes.sh --todas`, actualiza a `2.0.0`, radica una solicitud y revierte a `1.0.0`. Corre `verificar.sh`. ¿Qué pasó y por qué la 1.0.0 está «lista» pero no funciona? Compara con `ejercicios/salidas/11-migracion-no-se-revierte.txt`. Para empezar de cero: `kubectl delete -f k8s/` y `kubectl apply -f k8s/`.
- **El archivo y el clúster no coinciden.** Después de un `rollout undo`, ¿qué versión dice `k8s/02-villa-nube.yaml` y cuál está corriendo? Es la misma **deriva** que viste en Terraform. ¿Cómo la evitarías?
- Ayuda a otra persona de tu sala: explicar es la mejor forma de aprender.

> Material de apoyo generado con asistencia de IA y revisado por el profesor del curso.
