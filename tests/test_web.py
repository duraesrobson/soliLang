"""Testes da fachada usada pela interface web (soliLang Studio).

A fachada é Python puro: os mesmos testes valem para o uso local e para o
Pyodide no navegador, sem precisar abrir um navegador.
"""

import json
import unittest

from web.api import analisar, executar


class TestExecutar(unittest.TestCase):
    def test_programa_valido_devolve_saida_e_estoque(self):
        codigo = (
            "INICIO\n"
            "    DOACAO ARROZ, 10;\n"
            "    DISTRIBUIR ARROZ, 3;\n"
            "    CONSULTA ARROZ;\n"
            "FIM"
        )

        resultado = executar(codigo)

        self.assertTrue(resultado["ok"])
        self.assertEqual(resultado["saida"], ["Consulta ARROZ: 7 unidades"])
        self.assertEqual(resultado["estoque"], {"ARROZ": 7})
        self.assertEqual(resultado["delta"], {"ARROZ": 7})
        self.assertEqual(resultado["instrucoes"], 3)

    def test_estoque_inicial_e_somado(self):
        resultado = executar(
            "INICIO\n    DOACAO ARROZ, 5;\nFIM",
            json.dumps({"ARROZ": 10}),
        )

        self.assertEqual(resultado["estoque"], {"ARROZ": 15})
        self.assertEqual(resultado["delta"], {"ARROZ": 5})

    def test_relatorio_lista_em_ordem_alfabetica(self):
        codigo = (
            "INICIO\n"
            "    DOACAO FEIJAO, 2;\n"
            "    DOACAO ARROZ, 1;\n"
            "    RELATORIO;\n"
            "FIM"
        )

        resultado = executar(codigo)

        self.assertTrue(resultado["ok"])
        self.assertIn("ARROZ: 1 unidades", resultado["saida"])
        self.assertIn("FEIJAO: 2 unidades", resultado["saida"])

    def test_erro_lexico_aponta_tipo_e_linha(self):
        resultado = executar("INICIO\n    DOACAO arroz, 2;\nFIM")

        self.assertFalse(resultado["ok"])
        self.assertEqual(resultado["erro"]["tipo"], "Erro léxico")
        self.assertEqual(resultado["erro"]["linha"], 2)
        self.assertIn("maiúscula", resultado["erro"]["mensagem"])

    def test_erro_sintatico_aponta_tipo_e_linha(self):
        resultado = executar("INICIO\n    DOACAO ARROZ 2;\nFIM")

        self.assertFalse(resultado["ok"])
        self.assertEqual(resultado["erro"]["tipo"], "Erro sintático")
        self.assertEqual(resultado["erro"]["linha"], 2)

    def test_erro_semantico_nao_altera_estoque(self):
        codigo = (
            "INICIO\n"
            "    DOACAO ARROZ, 4;\n"
            "    DISTRIBUIR ARROZ, 10;\n"
            "FIM"
        )

        resultado = executar(codigo)

        self.assertFalse(resultado["ok"])
        self.assertEqual(resultado["erro"]["tipo"], "Erro semântico")
        self.assertEqual(resultado["estoque"], {})
        self.assertEqual(resultado["delta"], {})
        self.assertEqual(resultado["saida"], [])

    def test_erro_preserva_estoque_de_entrada(self):
        resultado = executar(
            "INICIO\n    DISTRIBUIR ARROZ, 99;\nFIM",
            json.dumps({"ARROZ": 2}),
        )

        self.assertFalse(resultado["ok"])
        self.assertEqual(resultado["estoque"], {"ARROZ": 2})

    def test_estoque_invalido_devolve_erro_de_entrada(self):
        resultado = executar("INICIO\nFIM", "{nao é json}")

        self.assertFalse(resultado["ok"])
        self.assertEqual(resultado["erro"]["tipo"], "Erro de entrada")

    def test_programa_vazio_e_valido(self):
        resultado = executar("INICIO\nFIM")

        self.assertTrue(resultado["ok"])
        self.assertEqual(resultado["saida"], [])
        self.assertEqual(resultado["estoque"], {})


class TestAnalisar(unittest.TestCase):
    def test_tokens_do_programa(self):
        resultado = analisar("INICIO\n    DOACAO ARROZ, 2;\nFIM", "tokens")

        self.assertTrue(resultado["ok"])
        self.assertEqual(
            [token["tipo"] for token in resultado["tokens"]],
            [
                "INICIO",
                "DOACAO",
                "ID",
                "VIRGULA",
                "NUM",
                "PONTO_VIRGULA",
                "FIM",
            ],
        )
        self.assertEqual(resultado["tokens"][2]["valor"], "ARROZ")

    def test_arvore_sintatica_descreve_instrucoes(self):
        codigo = (
            "INICIO\n"
            "    DOACAO ARROZ, 2;\n"
            "    CONSULTA ARROZ;\n"
            "    RELATORIO;\n"
            "FIM"
        )

        resultado = analisar(codigo, "ast")

        self.assertTrue(resultado["ok"])
        self.assertEqual(
            [instrucao["texto"] for instrucao in resultado["instrucoes"]],
            ["DOACAO ARROZ, 2;", "CONSULTA ARROZ;", "RELATORIO;"],
        )
        self.assertEqual(resultado["instrucoes"][1]["tipo"], "Consulta")

    def test_erro_lexico_na_analise(self):
        resultado = analisar("INICIO\n  CONSULTA arroz;\nFIM", "tokens")

        self.assertFalse(resultado["ok"])
        self.assertEqual(resultado["erro"]["tipo"], "Erro léxico")

    def test_modo_desconhecido(self):
        resultado = analisar("INICIO\nFIM", "bytecode")

        self.assertFalse(resultado["ok"])
        self.assertEqual(resultado["erro"]["tipo"], "Erro de entrada")


if __name__ == "__main__":
    unittest.main()
