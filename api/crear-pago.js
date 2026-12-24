export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  try {
    const { items, payer, discountApplied, shippingCost } = req.body;
    const factor = discountApplied ? 0.9 : 1; // Aplica 10% si usó VOLT10

    const mpItems = items.map((item) => ({
      title: item.color ? `${item.name} (${item.color})` : item.name,
      quantity: Number(item.qty),
      unit_price: Math.round(Number(item.price) * factor),
      currency_id: 'CLP',
    }));

    if (Number(shippingCost) > 0) {
      mpItems.push({
        title: 'Costo de envío internacional',
        quantity: 1,
        unit_price: Math.round(Number(shippingCost)),
        currency_id: 'CLP',
      });
    }

    const origin = req.headers.origin || `https://${req.headers.host}`;
    const fullAddress = `${payer.address || ''}, ${payer.comuna || ''}`.trim();

    const response = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        items: mpItems,
        payer: {
          name: payer.name,
          email: payer.email,
          identification: payer.rut ? {
            type: 'RUT',
            number: payer.rut,
          } : undefined,
          phone: payer.phone ? {
            number: payer.phone,
          } : undefined,
          address: fullAddress ? {
            street_name: fullAddress,
          } : undefined,
        },
        external_reference: `VD | ${payer.name} | RUT:${payer.rut} | TEL:${payer.phone || 'N/A'} | DIR:${fullAddress}`,
        metadata: {
          nombre: payer.name,
          rut: payer.rut,
          email: payer.email,
          telefono: payer.phone || 'No indicado',
          direccion: payer.address,
          comuna: payer.comuna,
          envio: Number(shippingCost) || 0,
        },
        back_urls: {
          success: `${origin}/?pago=exito`,
          failure: `${origin}/?pago=error`,
          pending: `${origin}/?pago=pendiente`,
        },
        auto_return: 'approved',
        statement_descriptor: 'VOLTDESK CHILE',
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(400).json({ error: data.message || 'Error al crear preferencia en Mercado Pago' });
    }

    return res.status(200).json({ init_point: data.init_point });
  } catch (error) {
    return res.status(500).json({ error: 'Error interno del servidor' });
  }
}
