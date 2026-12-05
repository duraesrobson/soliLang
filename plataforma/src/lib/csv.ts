type Celula = string | number | null | undefined;

function escapar(valor: Celula) {
  const texto = valor == null ? "" : String(valor);
  return `"${texto.replace(/"/g, '""')}"`;
}

export function baixarCsv(
  nomeArquivo: string,
  cabecalho: string[],
  linhas: Celula[][],
  separador = ";"
) {
  const conteudo = [cabecalho, ...linhas]
    .map((linha) => linha.map(escapar).join(separador))
    .join("\r\n");

  const blob = new Blob([`\ufeff${conteudo}\r\n`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
