import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { SHOP_MANAGERS, getProduct } from '@/lib/shop';
import { deleteProductImage, hideProduct, showProduct } from '@/app/actions/shop';
import ProductForm from '../ProductForm';

export default async function EditProduct({ params, searchParams }) {
  await requireUser(SHOP_MANAGERS);
  const sp = await searchParams;
  const p = await getProduct(Number((await params).id));
  if (!p) notFound();
  return (
    <div style={{ maxWidth: 860 }}>
      <div className="small"><Link href="/shop/manage/products">← Products</Link></div>
      <div className="page-head">
        <div><h1>{p.name}</h1>{!p.active && <span className="badge b-neutral">Hidden from shop</span>}</div>
        <div className="row-actions">
          <Link className="btn secondary sm" href={`/shop/${p.id}`}>View in shop</Link>
          <form>
            <input type="hidden" name="id" value={p.id} />
            {p.active ? <button className="btn secondary sm" formAction={hideProduct}>Hide from shop</button> : <button className="btn sm" formAction={showProduct}>Show in shop</button>}
          </form>
        </div>
      </div>
      {sp?.created && <div className="alert ok">Product added. It&apos;s now in the shop.</div>}
      {p.images.length > 0 && (
        <div className="card">
          <h2>Pictures</h2>
          <div className="row-actions">
            {p.images.map((im, i) => (
              <form key={im.id} action={deleteProductImage} style={{ textAlign: 'center' }}>
                <input type="hidden" name="image_id" value={im.id} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/files/${im.thumb_path}`} alt="" className="slip-thumb" style={{ width: 90, height: 90 }} />
                <div className="small muted">{i === 0 ? 'Main' : `#${i + 1}`}</div>
                <button className="link-btn">Remove</button>
              </form>
            ))}
          </div>
        </div>
      )}
      <div className="card"><h2>Details</h2><ProductForm product={p} /></div>
    </div>
  );
}
