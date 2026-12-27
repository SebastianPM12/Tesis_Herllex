# Modelos activos: categorizacion y priorizacion SVM; asignacion LR

- `modelo_svm_categorizacion_final.joblib`: SVM lineal, siete categorias, entrenado con 576 originales y 724 derivados del conjunto historico.
- `modelo_svm_priorizacion_final.joblib`: SVM lineal, cuatro prioridades, entrenado con 576 originales y 263 derivados del conjunto historico.
- `modelo_lr_asignacion_final.joblib`: Regresion Logistica, tres etiquetas de tecnico; permanece sin cambios.
- `auditoria_modelos.json`: procedencia, hashes, clases y resultados historicos declarados en el paquete SVM.
- `informe_reentrenamiento.json`: procedencia y hash del modelo LR de asignacion.
- `herlles_svm.py` en la raiz del backend: clase y preprocesamiento originales necesarios para deserializar los SVM. Se verifica su SHA-256 antes de importarlo.

El identificador de version para tickets nuevos es `svm-cp-lr-a-v3`. El JSON `ticket_ml_predicciones.margenes` marca `tipo: mixto` y distingue el metodo de cada tarea en `tipos`. Las salidas de categorizacion y priorizacion son margenes de `decision_function`, no probabilidades; `tickets.confianza_clasificacion` queda `NULL`. La asignacion mantiene `predict_proba` y la regla de carga y tecnico activo existente.

Los resultados 70/30 entregados son referencias historicas: Macro-F1 61,31 % para categorizacion y 47,43 % para priorizacion. Se obtuvieron con 403 casos de entrenamiento y 173 de prueba. Los artefactos finales se reajustaron con los 576 casos originales y no se han evaluado sobre un conjunto independiente nuevo. El test historico fue consultado en experimentos previos. No atribuir esas metricas al refit final ni interpretar margenes como confianza.

Los archivos LR anteriores y SVM V1 se conservan para trazabilidad y respaldo. La tabla historica no se reescribe y no se requiere migracion de base de datos.
