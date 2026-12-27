"""Preprocesamiento histórico de HERLLES. Mantener este módulo en el PYTHONPATH."""
import re
import unicodedata
from functools import lru_cache
import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix, hstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize
from sklearn.svm import LinearSVC
from nltk.stem.snowball import SpanishStemmer

PATTERNS=[r'\b(error|fall[ao]|excepcion|incorrect\w*|equivoc\w*|defecto|bug|romp\w*|corrup\w*)\b',r'\b(no|nunca|jamas|sin|impide|imposible)\b',r'\b(no se|no pod\w*|no funcion\w*|no mostr\w*|no aparec\w*|no guard\w*|no carg\w*|no permit\w*)\b',r'\b(necesit\w*|requer\w*|solicit\w*|pedid\w*|debe\w*|falta\w*|quier\w*|dese\w*)\b',r'\b(nuev\w*|agreg\w*|anad\w*|incorpor\w*|implement\w*|crea\w*|permit\w*|habilit\w*)\b',r'\b(mejor\w*|facilit\w*|simplific\w*|automatiz\w*|optim\w*|personaliz\w*|comod\w*|usabili\w*)\b',r'\b(lent\w*|demor\w*|tard\w*|segundos?|minutos?|tiempo|rendimiento|velocidad|carga|latencia|timeout|congel\w*|bloque\w*)\b',r'\b(memoria|cpu|servidor|recursos?|consumo|cache|consultas?|indices?|pesad\w*)\b',r'\b(segur\w*|vulnerab\w*|ataque|riesgo|cifrad\w*|encript\w*|inyeccion|token|sesion|autentic\w*)\b',r'\b(permiso\w*|roles?|acceso\w*|contrasena\w*|privilegi\w*|autoriz\w*|credencial\w*)\b',r'\b(configur\w*|parametr\w*|ajuste\w*|preferencia\w*|opcion\w*|entorno|variable\w*|instal\w*)\b',r'\b(document\w*|manual\w*|guia\w*|tutorial\w*|instruccion\w*|ayuda|capacit\w*|explic\w*|referencia\w*)\b',r'\b(mensaje\w*|aviso\w*|notific\w*|alerta\w*)\b',r'\b(antes|despues|ahora|actualmente|siempre|a veces|al intentar|en lugar)\b',r'\b(registr\w*|guard\w*|actualiz\w*|elimin\w*|edit\w*|valid\w*|export\w*|import\w*)\b']
P = [re.compile(p) for p in PATTERNS]

@lru_cache(maxsize=1)
def _stemmer():
    return SpanishStemmer()

@lru_cache(maxsize=100000)
def _stem(w):
    return _stemmer().stem(w)

def norm(t):
    return ''.join(c for c in unicodedata.normalize('NFKD',str(t).lower()) if not unicodedata.combining(c))

def stems(t):
    return ' '.join(_stem(w) for w in re.findall(r'\b\w+\b',norm(t)))

def concepts(d):
    rows=[]
    for t,de in zip(d.titulo,d.descripcion):
        row=[]
        for s in (norm(t),norm(de)):
            row.extend([float(bool(p.search(s))) for p in P])
            row.extend([np.log1p(len(s.split()))/5,float('?' in s)])
        rows.append(row)
    return csr_matrix(np.array(rows))

def make_input(data):
    """Preferir registros con título y descripción por separado.
    Los strings se dividen en el primer '. ' solo como compatibilidad.
    """
    if isinstance(data,pd.DataFrame):
        d=data.copy()
    elif isinstance(data,dict):
        d=pd.DataFrame([data])
    else:
        if isinstance(data,str): data=[data]
        data=list(data)
        if not data: raise ValueError('Sin incidencias')
        if all(isinstance(x,str) for x in data):
            d=pd.DataFrame([dict(titulo=x.partition('. ')[0],
                                 descripcion=x.partition('. ')[2],texto=x) for x in data])
        else:
            d=pd.DataFrame(data)
    if not {'titulo','descripcion'}<=set(d):
        raise ValueError('Se requieren titulo y descripcion')
    for c in ['titulo','descripcion']:
        d[c]=d[c].fillna('').astype(str)
    if 'texto' not in d: d['texto']=d.titulo+'. '+d.descripcion
    else: d['texto']=d['texto'].fillna('').astype(str)
    return d

class HerllesSVM:
    """LinearSVC con los tres bloques TF-IDF y, si corresponde, conceptos."""
    def __init__(self,C,concept_weight,task,metadata=None):
        self.C=C
        self.concept_weight=concept_weight
        self.task=task
        self.metadata=metadata or {}
        self.vectorizers={}
        self.model=LinearSVC(C=C,random_state=42,max_iter=5000)

    def _matrix(self,d,fit=False):
        parts=[]
        for kind in ['stem','char','stem_title']:
            val=d['titulo' if kind=='stem_title' else 'texto']
            if kind!='char': val=val.map(stems)
            if fit:
                self.vectorizers[kind]=(TfidfVectorizer(analyzer='char_wb',ngram_range=(3,5),min_df=2,
                        sublinear_tf=True,strip_accents='unicode',max_features=16000) if kind=='char' else
                        TfidfVectorizer(ngram_range=(1,2),sublinear_tf=True,min_df=1,max_features=16000))
                parts.append(self.vectorizers[kind].fit_transform(val))
            else:
                parts.append(self.vectorizers[kind].transform(val))
        if self.concept_weight:
            parts.append(normalize(concepts(d))*self.concept_weight)
        return normalize(hstack(parts).tocsr())

    def fit(self,data,y,sample_weight=None):
        self.model.fit(self._matrix(make_input(data),fit=True),y,sample_weight=sample_weight)
        self.classes_=self.model.classes_
        return self

    def predict(self,data):
        return self.model.predict(self._matrix(make_input(data)))

    def decision_function(self,data):
        return self.model.decision_function(self._matrix(make_input(data)))
