"""Menú de la tienda: máquina → subtipo → productos.

La base agrupa por categoría, no por máquina; esta tabla es la que manda en la página.
Un producto nuevo que no esté aquí no se pierde: sale al final, en «Más productos».
"""

# (ancla, máquina, [(ancla, subtipo, [SKU])])
MAQUINAS = [
    ("laser", "Láser", [
        ("papel-picado", "Papel picado", ["PAP-01", "PAP-02", "PAP-03"]),
        ("grabado-mdf", "Grabado de fotos en MDF", ["MDF-02"]),
        ("cajas", "Cajas", ["MDF-03"]),
        ("rompecabezas", "Rompecabezas", ["MDF-01"]),
        ("termos", "Termos", ["TER-01", "TER-02"]),
        ("placas", "Placas de aluminio", ["ALU-01", "ALU-02"]),      # -definir-: ¿se hacen con láser?
        ("adornos", "Adornos navideños", ["NAV-01"]),
    ]),
    ("impresion-3d", "Impresión 3D", [
        ("llaveros", "Llaveros", ["3D-01", "3D-07"]),
        ("nombres", "Nombres con moño", ["3D-02"]),
        ("oficina", "Oficina", ["3D-03"]),
        ("recuerdos", "Recuerdos", ["3D-04"]),
        ("a-la-medida", "A la medida", ["3D-05", "3D-06"]),
    ]),
    # -definir-: credenciales, sublimación, restauración y encuadernado están aquí por ser de impresión
    ("print-cut", "Print & Cut", [
        ("stickers", "Stickers", ["STK-01", "STK-02", "STK-03"]),
        ("fotos", "Fotos y posters", ["IMP-01", "IMP-02"]),
        ("credenciales", "Credenciales PVC", ["PVC-01", "PVC-02"]),
        ("sublimacion", "Bolsas y playeras", ["SUB-01"]),
        ("restauracion", "Restauración de fotos", ["RES-01"]),
        ("encuadernado", "Encuadernado", ["ENC-01"]),
    ]),
]

# (ancla, subtipo, SKU, opción ya elegida). Solo opciones que existen en la base.
PAQUETES = [("paquete-adornos", "Adornos navideños", "NAV-01", "Paquete de 6 adornos")]

# Productos que bajan de precio por cantidad y se anuncian en Promociones
POR_CANTIDAD = ["3D-01", "TER-01", "IMP-01", "PVC-01"]

# No necesitan texto ni archivo del cliente
SIN_PERSONALIZAR = {"IMP-02"}


def armar(prods, precios, promociones, dinero, plural) -> list[dict]:
    """[{ancla, nombre, subtipos: [{ancla, nombre, tarjetas: [...]}]}] listo para la plantilla."""
    por_sku = {p["sku"]: p for p in prods}
    normal = lambda p: {"p": p, "titulo": p["nombre"], "variante": None, "cantidad": None,
                        "dato": f"desde {dinero(p['precio_desde'])}" if p["precio_desde"] is not None else "Por cotizar"}
    maquinas, usados = [], set()
    for ancla, nombre, subtipos in MAQUINAS:
        lista = []
        for a, n, skus in subtipos:
            tarjetas = [normal(por_sku[s]) for s in skus if s in por_sku]
            usados.update(skus)
            if tarjetas:
                lista.append({"ancla": a, "nombre": n, "tarjetas": tarjetas})
        maquinas.append({"ancla": ancla, "nombre": nombre, "subtipos": lista})

    paquetes = []
    for a, n, sku, variante in PAQUETES:
        rangos = precios.get((sku, variante))
        if sku in por_sku and rangos:
            paquetes.append({"ancla": a, "nombre": n, "tarjetas": [{
                "p": por_sku[sku], "titulo": variante, "variante": variante, "cantidad": None,
                "dato": dinero(rangos[0]["precio"])}]})
    maquinas.append({"ancla": "paquetes", "nombre": "Paquetes", "subtipos": paquetes})

    vigentes = [{"p": por_sku[r["sku"]], "titulo": r["nombre"], "variante": None, "cantidad": None,
                 "dato": f"hasta el {r['vigente_hasta']:%d/%m/%Y}" if r["vigente_hasta"] else "", "texto": r["descripcion"]}
                for r in promociones if r["sku"] in por_sku]
    cantidad = []
    for sku in POR_CANTIDAD:
        clave = next((k for k in precios if k[0] == sku and len(precios[k]) > 1), None)
        if sku in por_sku and clave:
            p, r = por_sku[sku], precios[clave][-1]
            cantidad.append({"p": p, "titulo": p["nombre"], "variante": clave[1], "cantidad": r["cantidad_min"],
                             "dato": f"{r['cantidad_min']} {plural(p['unidad'], 2)} o más: {dinero(r['precio'])} c/u"
                                     + (f" ({clave[1]})" if clave[1] else "")})
    maquinas.append({"ancla": "promociones", "nombre": "Promociones", "subtipos": [s for s in (
        {"ancla": "vigentes", "nombre": "De temporada", "tarjetas": vigentes},
        {"ancla": "por-cantidad", "nombre": "Precio por cantidad", "tarjetas": cantidad}) if s["tarjetas"]]})

    resto = [normal(p) for p in prods if p["sku"] not in usados]
    if resto:
        maquinas.append({"ancla": "mas-productos", "nombre": "Más productos", "subtipos": [
            {"ancla": "otros", "nombre": "Otros", "tarjetas": resto}]})
    return [m for m in maquinas if m["subtipos"]]
