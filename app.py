import os
import pandas as pd
from flask import Flask, render_template, request, send_from_directory, redirect, url_for, send_file
from datetime import datetime
import zipfile
import pyexcel

app = Flask(__name__)

UPLOAD_FOLDER = "uploads" 
RESULT_FOLDER = "resultados"
ALLOWED_EXTENSIONS = {'xls', 'xlsx', 'csv'}

app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER
app.config["RESULT_FOLDER"] = RESULT_FOLDER

os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(RESULT_FOLDER, exist_ok=True)

def gerar_nome_unico(caminho):
    base, ext = os.path.splitext(caminho)
    contador = 1
    novo_caminho = caminho

    while os.path.exists(novo_caminho):
        novo_caminho = f"{base} ({contador}){ext}"
        contador += 1

    return novo_caminho

def converter_xlsx_para_xls(caminho_xlsx):
    caminho_xls = gerar_nome_unico(caminho_xlsx.replace(".xlsx", ".xls"))
    pyexcel.save_book_as(file_name=caminho_xlsx, dest_file_name=caminho_xls)
    os.remove(caminho_xlsx)
    return caminho_xls


def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


PREDEFINED_GROUPS = {
    "Minilivro": ["Minilivro", "Gibi"],
    "Shrink": [
        "365 atividades","Aquarela","Banho","Banho com alça","Banho com argola","Box","Box mini 6",
        "Box Principis","Box mini","Box torre","Caneta mágica","Diário mágico","Embalagem Econômica",
        "Flash cards","Kit borrachas divertidas","Kit de atividades + lápis de cor",
        "Kit escolar - apontador","Kit exclusivo","Kit livro com quebra-cabeça",
        "Kits Principis","Livro magnético","Livro tapete","Aquabook","Kit","Pano","Dedoche",
        "Comfy and Cozy Capa Dura","Fantoche","Kit scrapbook","Super pack","Kit de mágica","Kit Tricaju"
    ],
    "Principis": [
        "Principis","Principis,Ciranda Jovem","Mood","Ativamente","Tricaju","Trend"
        ],
    
    "Literatura infantil": [
        "Literatura infantil","Comfy and cozy books"
        ],

    "Dropshipping": [
        "Literatus"
        ]
}


@app.route("/", methods=["GET", "POST"])
def index():
    if request.method == "POST":
        file = request.files.get("file")
        if not file or file.filename == "":
            return "Arquivo inválido", 400

        if allowed_file(file.filename):
            for f in os.listdir(UPLOAD_FOLDER):
                os.remove(os.path.join(UPLOAD_FOLDER, f))

            filepath = os.path.join(UPLOAD_FOLDER, file.filename)
            file.save(filepath)
            return redirect(url_for("grupos"))

    return render_template("index.html")



@app.route("/grupos")
def grupos():
    filepath = os.path.join(UPLOAD_FOLDER, os.listdir(UPLOAD_FOLDER)[0])
    ext = filepath.rsplit(".", 1)[1].lower()
    df = pd.read_csv(filepath) if ext == "csv" else pd.read_excel(filepath)

    df.rename(columns={
        "ID externo": "ISBN",
        "Quantidade solicitada": "Quantidade",
        "Preço unitário": "Preço líquido",
        "Desconto(%)": "Desconto"
    }, inplace=True)

    coluna = next(c for c in df.columns if "linha" in c.lower() and "produto" in c.lower())
    counts = df[coluna].astype(str).str.strip().value_counts()

    return render_template(
        "selecionar_grupos.html",
        linhas_counts=[{"linha": k, "count": int(v)} for k, v in counts.items()],
        linhas=list(counts.index),
        total_geral=int(counts.sum()),
        coluna=coluna,
        predefined=PREDEFINED_GROUPS
    )


@app.route("/processar_final", methods=["POST"])
def processar_final():
    filepath = os.path.join(UPLOAD_FOLDER, os.listdir(UPLOAD_FOLDER)[0])
    ext = filepath.rsplit(".", 1)[1].lower()
    df = pd.read_csv(filepath) if ext == "csv" else pd.read_excel(filepath)

    df.rename(columns={
        "ID externo": "ISBN",
        "Quantidade solicitada": "Quantidade",
        "Preço unitário": "Preço líquido",
        "Desconto(%)": "Desconto"
    }, inplace=True)

    df.columns = [c.strip() for c in df.columns]
    coluna = request.form.get("coluna")

    for f in os.listdir(RESULT_FOLDER):
        os.remove(os.path.join(RESULT_FOLDER, f))

    grupos = []
    for key in request.form:
        if key.startswith("grupo_nome_"):
            n = int(key.split("_")[-1])
            nome = request.form[key].strip()
            itens = request.form.getlist(f"grupo_{n}")
            if nome and itens:
                grupos.append((nome, itens))

    df_restante = df.copy()
    arquivos = []
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")

    def salvar_partes(df_base, nome_base):
        for i in range(0, len(df_base), 100):
            parte = df_base.iloc[i:i+100].copy()

            if parte.shape[1] >= 5:
                parte.drop(parte.columns[4], axis=1, inplace=True)

            parte.iloc[:, 0] = parte.iloc[:, 0].astype(int)

            temp = gerar_nome_unico(
                os.path.join(RESULT_FOLDER, f"{nome_base}_{timestamp}_{i//100+1}.xlsx")
            )
            parte.to_excel(temp, index=False, header=False)
            arquivos.append(os.path.basename(converter_xlsx_para_xls(temp)))

    for nome, itens in grupos:
        mask = df_restante[coluna].astype(str).str.strip().isin(itens)
        salvar_partes(df_restante[mask], nome)
        df_restante = df_restante[~mask]

    if not df_restante.empty:
        salvar_partes(df_restante, "NAO_AGRUPADOS")

    return render_template("resultados.html", arquivos=arquivos)


@app.route("/download/<filename>")
def download_file(filename):
    return send_from_directory(RESULT_FOLDER, filename, as_attachment=True)


@app.route("/download_all")
def download_all():
    zip_name = f"planilhas_{datetime.now().strftime('%Y%m%d_%H%M%S')}.zip"
    zip_path = os.path.join(RESULT_FOLDER, zip_name)

    with zipfile.ZipFile(zip_path, "w") as zipf:
        for f in os.listdir(RESULT_FOLDER):
            if f.endswith(".xls"):
                zipf.write(os.path.join(RESULT_FOLDER, f), f)

    return send_file(zip_path, as_attachment=True)


if __name__ == "__main__":
    app.run(debug=True)
