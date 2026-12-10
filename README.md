# Caramelin — catálogo web

Catálogo público y adaptable a móviles con fotos de producto separadas del arte original, nombres y precios escritos en cada tarjeta, controles de cantidad, carrito y pedidos por WhatsApp, con opción de elegir entre **+51 958 991 667** y **+51 984 107 322**. Incluye el logo, las instrucciones de compra y la ubicación que aparecen en las tres primeras páginas del catálogo. Los pagos por Yape o Plin se coordinan por mensaje; el sitio no procesa pagos.

La guía de compra indica recojo en tienda para Lima y un costo adicional de S/ 8 para llevar el pedido a una agencia indicada por clientes de provincia, tal como se lee en el catálogo. La dirección publicada es Jr. Huallaga 533, stand 334–424, referencia: cruce de Abancay con Huallaga. El mapa del catálogo enlaza a una búsqueda de esa dirección en Google Maps.

## Catálogo y precios

Los nombres, precios y tramos por cantidad se incorporaron de las fichas visuales de las páginas 4 a 202 del PDF. La web usa recortes de las fotos del producto para no depender de los textos impresos dentro de la imagen de referencia. Las fichas se pueden recorrer por seis categorías, además de usar el buscador; la clasificación se basa en el nombre de cada artículo. Las cantidades y precios unitarios con tramo explícito (por ejemplo, "2 unidades: S/ 4.50 c/u") se calculan en la tarjeta, el carrito y el pedido de WhatsApp.

Cuando una ficha indica un precio por paquete o por una variante/talla, o no aclara un precio unitario, la tarjeta muestra esa condición y el mensaje solicita confirmarlo. Por ejemplo, el disfraz de Chucky ofrece precios diferentes por talla, y la ficha del llavero de girasol no muestra precio. En estos casos el subtotal automático no incluye ese artículo hasta que Caramelin confirme el precio correspondiente.

## Publicar en Netlify

1. Sube la carpeta completa del proyecto a un repositorio Git o usa **Add new site → Deploy manually** y arrastra esta carpeta.
2. `netlify.toml` publica la raíz sin comando de compilación.
3. Comprueba el catálogo y el flujo de WhatsApp desde un teléfono.
4. Si quieres usar un dominio propio, configúralo desde **Domain management** en Netlify.

También sirve cualquier hosting estático que publique `index.html`, `styles.css`, `app.js` y la carpeta `assets/`.

Antes de publicar, confirma disponibilidad real: el catálogo fuente no incluye inventario. Treinta y una fichas no especifican precio para una sola unidad o dependen de una presentación por paquete; confirma ese dato antes de aceptar esos pedidos. Tres requieren además una confirmación particular: talla del disfraz de Chucky, presentación/precio del Post-it transparente y precio del llavero de girasol. Las demás condiciones por paquete o por mayor quedan indicadas en sus fichas.

El sitio no se ha desplegado ni publicado.
