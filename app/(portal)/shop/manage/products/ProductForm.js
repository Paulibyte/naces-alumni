'use client';
import { useActionState, useEffect, useRef } from 'react';
import { saveProduct } from '@/app/actions/shop';

export default function ProductForm({ product }) {
  const [state, action, pending] = useActionState(saveProduct, null);
  const files = useRef(null);
  useEffect(() => { if (state?.ok && files.current) files.current.value = ''; }, [state]);
  const p = product || {};
  return (
    <form action={action}>
      {state?.error && <div className="alert error">{state.error}</div>}
      {state?.ok && <div className="alert ok">{state.ok}</div>}
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="grid g2" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="p_name">Name</label><input id="p_name" name="name" type="text" required defaultValue={p.name} placeholder="e.g. Association Polo Shirt" /></div>
        <div className="field"><label htmlFor="p_cat">Category (optional)</label><input id="p_cat" name="category" type="text" defaultValue={p.category || ''} placeholder="e.g. Uniforms, Souvenirs" /></div>
      </div>
      <div className="grid g3" style={{ gap: 12 }}>
        <div className="field"><label htmlFor="p_price">Price (₦)</label><input id="p_price" name="price" type="number" min="1" step="0.01" required defaultValue={p.price ?? ''} /></div>
        <div className="field"><label htmlFor="p_stock">Quantity in stock</label><input id="p_stock" name="stock" type="number" min="0" step="1" defaultValue={p.stock ?? ''} /><div className="hint">Leave blank for no limit (made to order).</div></div>
        <div className="field"><label htmlFor="p_optlabel">Choice name (optional)</label><input id="p_optlabel" name="option_label" type="text" defaultValue={p.option_label || ''} placeholder="e.g. Size" /></div>
      </div>
      <div className="field"><label htmlFor="p_opts">Choices (optional)</label><input id="p_opts" name="options" type="text" defaultValue={p.options || ''} placeholder="e.g. S, M, L, XL, XXL — separated by commas" /></div>
      <div className="field"><label htmlFor="p_desc">Description</label><textarea id="p_desc" name="description" defaultValue={p.description || ''} /></div>
      <div className="field">
        <label htmlFor="p_imgs">{product ? 'Add pictures' : 'Pictures'}</label>
        <input id="p_imgs" ref={files} name="images" type="file" multiple accept="image/jpeg,image/png,image/webp" />
        <div className="hint">Up to 6 pictures, JPG/PNG/WEBP. The first one is shown in the shop.</div>
      </div>
      <button className="btn" disabled={pending}>{pending ? 'Saving…' : product ? 'Save product' : 'Add product'}</button>
    </form>
  );
}
