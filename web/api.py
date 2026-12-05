"""Fachada da soliLang para a interface web.

Este módulo não sabe nada sobre HTTP, navegador ou Pyodide: recebe texto e
devolve dicionários prontos para virar JSON. Assim ele é testado com o mesmo
unittest do resto do projeto e reaproveitado no navegador sem alterações.

    executar(codigo, estoque_json)   -> saida + estoque final
    analisar(codigo, modo, estoque_json) -> tokens ou árvore sintática
"""

import io
import json
from contextlib import redirect_stdout

from solilang.ast_nodes import Consulta, Distribuicao, Doacao, Relatorio
from solilang.errors import SoliLangError
from solilang.interpreter import Interpretador
from solilang.lexer import Lexer
from solilang.parser import Parser
from solilang.semantic import validar


class ErroDeEntrada(Exception):
    """problema no JSON de estoque enviado pela interface"""


def _ler_estoque(estoque_json):
    """converte o JSON recebido em um dicionário {ITEM: quantidade}."""
    if not estoque_json:
        return {}

    try:
        estoque = json.loads(estoque_json)
    except (TypeError, ValueError) as erro:
        raise ErroDeEntrada(f"estoque inválido: {erro}") from erro

    if not isinstance(estoque, dict):
        raise ErroDeEntrada("o estoque deve ser um objeto JSON {ITEM: quantidade}")

    limpo = {}
    for item, quantidade in estoque.items():
        if not isinstance(item, str) or not item:
            raise ErroDeEntrada("os nomes dos itens devem ser textos não vazios")
        if isinstance(quantidade, bool) or not isinstance(quantidade, int):
            raise ErroDeEntrada(f"a quantidade de {item} deve ser um número inteiro")
        if quantidade < 0:
            raise ErroDeEntrada(f"a quantidade de {item} não pode ser negativa")
        limpo[item] = quantidade

    return limpo


def _erro(tipo, linha, mensagem, formatada=None):
    """estrutura única de erro devolvida à interface."""
    return {
        "ok": False,
        "erro": {
            "tipo": tipo,
            "linha": linha,
            "mensagem": mensagem,
            "formatada": formatada or f"{tipo} na linha {linha}: {mensagem}",
        },
    }


def _erro_solilang(erro):
    return _erro(erro.rotulo, erro.linha, erro.mensagem, erro.formatar())


def _delta(estoque_inicial, estoque_final):
    """diferença entre o estoque antes e depois, só com itens que mudaram."""
    itens = set(estoque_inicial) | set(estoque_final)
    return {
        item: estoque_final.get(item, 0) - estoque_inicial.get(item, 0)
        for item in sorted(itens)
        if estoque_final.get(item, 0) != estoque_inicial.get(item, 0)
    }


def _descrever(instrucao):
    """devolve a instrução no formato em que foi escrita."""
    if isinstance(instrucao, Doacao):
        return f"DOACAO {instrucao.item}, {instrucao.quantidade};"
    if isinstance(instrucao, Consulta):
        return f"CONSULTA {instrucao.item};"
    if isinstance(instrucao, Distribuicao):
        return f"DISTRIBUIR {instrucao.item}, {instrucao.quantidade};"
    if isinstance(instrucao, Relatorio):
        return "RELATORIO;"
    return str(instrucao)


def executar(codigo, estoque_json="{}"):
    """processa um programa completo e devolve saída, estoque e diferenças.

    Um programa inválido nunca altera o estoque: a validação semântica roda
    antes da execução e, em caso de erro, o estoque devolvido é o de entrada.
    """
    try:
        estoque_inicial = _ler_estoque(estoque_json)
    except ErroDeEntrada as erro:
        return _erro("Erro de entrada", 0, str(erro))

    try:
        tokens = Lexer(codigo).tokenizar()
        programa = Parser(tokens).analisar()
        validar(programa, estoque_inicial)

        interpretador = Interpretador(estoque_inicial)
        impressao = io.StringIO()
        with redirect_stdout(impressao):
            interpretador.executar(programa)
    except SoliLangError as erro:
        return {
            **_erro_solilang(erro),
            "saida": [],
            "estoque": estoque_inicial,
            "delta": {},
        }
    except Exception as erro:  # pragma: no cover - proteção da interface
        return {
            **_erro("Erro interno", 0, str(erro)),
            "saida": [],
            "estoque": estoque_inicial,
            "delta": {},
        }

    estoque_final = interpretador.estoque
    return {
        "ok": True,
        "saida": impressao.getvalue().splitlines(),
        "estoque": estoque_final,
        "delta": _delta(estoque_inicial, estoque_final),
        "instrucoes": len(programa.instrucoes),
    }


def analisar(codigo, modo="tokens", estoque_json="{}"):
    """mostra os tokens ou a árvore sintática do programa."""
    try:
        estoque = _ler_estoque(estoque_json)
    except ErroDeEntrada as erro:
        return _erro("Erro de entrada", 0, str(erro))

    if modo not in ("tokens", "ast"):
        return _erro("Erro de entrada", 0, f"modo desconhecido: {modo}")

    try:
        tokens = Lexer(codigo).tokenizar()

        if modo == "tokens":
            return {
                "ok": True,
                "tokens": [
                    {
                        "tipo": token.tipo,
                        "valor": token.valor,
                        "linha": token.linha,
                        "coluna": token.coluna,
                    }
                    for token in tokens
                    if token.tipo != "EOF"
                ],
            }

        programa = Parser(tokens).analisar()
        validar(programa, estoque)
        return {
            "ok": True,
            "instrucoes": [
                {
                    "tipo": type(instrucao).__name__,
                    "linha": instrucao.linha,
                    "texto": _descrever(instrucao),
                }
                for instrucao in programa.instrucoes
            ],
        }
    except SoliLangError as erro:
        return _erro_solilang(erro)
