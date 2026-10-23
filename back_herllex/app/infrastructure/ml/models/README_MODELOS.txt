MODELOS ML DE PRODUCCIÓN V1
============================

Algoritmo seleccionado experimentalmente:
- SVM lineal + TF-IDF para categorización
- SVM lineal + TF-IDF para priorización
- SVM lineal + TF-IDF para asignación

Entrenamiento definitivo:
- 576 registros completos.
- No se calcula una nueva métrica usando estos mismos 576 registros.
- Las métricas oficiales siguen siendo las del TEST independiente de 116 registros.

Entradas:
- Categorización: Título + Descripción
- Priorización: Título + Descripción
- Asignación: Sistema + Título + Descripción

Integración prevista:
1. El backend carga los tres .joblib al iniciar.
2. Al crear un ticket, predice categoría y prioridad.
3. Para asignación, SVM entrega scores/ranking de técnicos.
4. Las reglas operativas revisan disponibilidad y carga actual.
5. Se asigna automáticamente al técnico elegible.
6. El supervisor puede corregir categoría, prioridad o técnico.
7. Se conserva predicción original y valor final para trazabilidad.

IMPORTANTE:
Los modelos .joblib solo deben cargarse desde archivos generados y controlados por el propio proyecto.
