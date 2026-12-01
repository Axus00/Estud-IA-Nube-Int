#!/usr/bin/env bash
# Clase 6 · Construye las versiones de Villa Nube DENTRO de minikube
# Uso, desde la carpeta clases/clase-06:
#   bash scripts/construir-imagenes.sh          (1.0.0, 1.1.0 y 1.2.0)
#   bash scripts/construir-imagenes.sh --todas  (además 2.0.0, para el ejercicio de datos)
#
# ¿Por qué dentro de minikube? El clúster tiene su propio Docker: no ve las imágenes de tu
# Docker Desktop. "minikube image build" construye directamente donde Kubernetes las busca.
# La primera imagen tarda 1 o 2 minutos (descarga Python); las demás, segundos (reusan capas).
set -e
cd "$(dirname "$0")/.."

versiones="1.0.0:estable 1.1.0:falta-config 1.2.0:error-oculto"
[ "${1:-}" = "--todas" ] && versiones="$versiones 2.0.0:migracion"

for par in $versiones; do
  version="${par%%:*}"; escenario="${par##*:}"
  echo "→ villa-nube:$version  ($escenario)"
  minikube image build -t "villa-nube:$version" \
    --build-opt="build-arg=APP_VERSION=$version" \
    --build-opt="build-arg=ESCENARIO=$escenario" \
    villa-nube
done

echo
echo "Imágenes de Villa Nube en minikube:"
minikube image ls | grep "villa-nube:" | sort
