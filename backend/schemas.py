"""Contratos de entrada e saída da API de atletas."""
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_serializer, model_validator


Categoria = Literal['mensalista', 'avulso']


class AtletaCadastro(BaseModel):
    categoria: Categoria = 'avulso'
    model_config = ConfigDict(str_strip_whitespace=True, extra='forbid')

    nome: str = Field(min_length=1, max_length=100, examples=['Gabriel'])
    posicao_id: int = Field(ge=0, description='ID da posição; 0 seleciona Linha (ID 6).', examples=[1])
    rating_inicial: float = Field(ge=0, le=10, allow_inf_nan=False, examples=[8.5])


class AtletaResposta(BaseModel):
    categoria: Categoria
    id: int
    nome: str
    posicao_id: int | None
    posicao: str
    funcao_id: int | None
    funcao: str
    posicao_anterior: str = Field(validation_alias='anterior')
    rating: float | None = Field(validation_alias='nota')
    rating_inicial: float | None = Field(validation_alias='nota_inicial')
    criado_em: datetime | None

    @field_serializer('rating', 'rating_inicial')
    def exibir_nota(self, nota: float | None):
        return round(nota, 1) if nota is not None else None


Id = Annotated[int, Field(gt=0)]
Nome = Annotated[str, Field(min_length=1, max_length=100)]


class Entrada(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra='forbid')


class GrupoEntrada(Entrada):
    nome: Nome


class VinculoEntrada(Entrada):
    categoria: Categoria = 'avulso'
    grupo_destino_id: Id
    rating_inicial: float = Field(ge=0, le=10, allow_inf_nan=False)


class AtletaEdicao(Entrada):
    categoria: Categoria | None = None
    nome: Nome | None = None
    posicao_id: Annotated[int, Field(ge=0)] | None = None
    funcao_id: Id | None = None

    @model_validator(mode='after')
    def validar_campos(self):
        if not self.model_fields_set:
            raise ValueError('Informe ao menos um campo para editar.')
        for campo in ('nome', 'posicao_id', 'categoria'):
            if campo in self.model_fields_set and getattr(self, campo) is None:
                raise ValueError(f'{campo} não pode ser nulo.')
        return self


class ExclusaoMultipla(Entrada):
    ids: list[Id] = Field(min_length=1)


class ResultadoExclusao(BaseModel):
    id: int
    excluido: bool
    motivo: str | None = None


class ReferenciaResposta(BaseModel):
    id: int
    nome: str


class MembroResposta(BaseModel):
    rating: float | None
    id: int
    nome: str
    posicao_id: int | None = None
    posicao: str = 'Sem posição selecionada'


class TimeResposta(BaseModel):
    id: int
    nome: str | None
    atletas: list[MembroResposta]


class SorteioEntrada(Entrada):
    atleta_ids: list[Id] = Field(min_length=2, description='IDs dos participantes; não repita IDs.')
    nomes: list[Nome] = Field(min_length=2, max_length=2, examples=[['Azul', 'Branco']])


class TimeSorteado(TimeResposta):
    rating_total: float
    rating_medio: float
    sem_rating: list[str]


class SorteioResposta(BaseModel):
    times: list[TimeSorteado]
    diferenca: float


class TimePrevia(BaseModel):
    nome: str
    atletas: list[MembroResposta]
    rating_total: float
    rating_medio: float
    sem_rating: list[str]


class PreviaResposta(BaseModel):
    times: list[TimePrevia]
    diferenca: float


class TimeConfirmacao(Entrada):
    nome: Nome
    atleta_ids: list[Id] = Field(min_length=1)


class ConfirmacaoEntrada(Entrada):
    confirmado: Literal[True]
    times: list[TimeConfirmacao] = Field(min_length=2, max_length=2)


Contagem = Annotated[int, Field(ge=0, le=2147483647, strict=True)]


class Participacao(Entrada):
    time_id: Id
    atleta_id: Id
    gols: Contagem = 0
    assistencias: Contagem = 0
    nota: float | None = Field(default=None, ge=0, le=10, allow_inf_nan=False)


class PartidaEdicao(Entrada):
    time1_id: Id
    time2_id: Id
    gols1: Contagem
    gols2: Contagem
    data: date = Field(examples=['2026-10-19'])
    participantes: list[Participacao] = Field(min_length=2)
    sem_autor1: Contagem = 0
    sem_autor2: Contagem = 0


class PartidaCadastro(PartidaEdicao):
    # Mantém o cadastro simples de placar usado pelo menu e clientes antigos.
    participantes: list[Participacao] | None = Field(default=None, min_length=2)
    vale_pontos: bool = Field(default=True, strict=True)


class EstatisticaResposta(BaseModel):
    time_id: int
    atleta_id: int
    gols: int
    assistencias: int


class PlacarResposta(BaseModel):
    id: int
    nome: str | None
    gols: int | None


class AvaliacaoResposta(BaseModel):
    atleta_id: int
    nome: str
    nota: float | None

    @field_serializer('nota')
    def exibir_nota(self, nota):
        return round(nota, 1) if nota is not None else None


class PartidaResposta(BaseModel):
    vale_pontos: bool
    id: int
    data: date | None
    times: list[PlacarResposta]
    participantes: list[EstatisticaResposta]
    avaliacoes: list[AvaliacaoResposta]


class AvaliacaoEntrada(Entrada):
    nota: float = Field(ge=0, le=10, allow_inf_nan=False, examples=[8.5])


class ArtilhariaResposta(BaseModel):
    atleta_id: int
    nome: str
    colocacao: int | None
    gols: int
    jogos: int
    vitorias: int
