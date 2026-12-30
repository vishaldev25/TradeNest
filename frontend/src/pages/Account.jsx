import { useState } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";

import { API, rowsOf } from "../api.js";
import { useApp } from "../context/AppContext.jsx";
import { useQuery } from "../hooks/useQuery.js";
import {
  ErrorMessage,
  Heading,
  Loading,
} from "../components/common/UI.jsx";

const emptyAddress = {
  fullName: "",
  phone: "",
  street: "",
  city: "",
  state: "",
  postalCode: "",
  country: "India",
};

export default function Account() {
  const { request, profile, notify } = useApp();
  const { result, loading, error, reload } = useQuery(API.addresses);
  const [form, setForm] = useState(emptyAddress);
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);

  const addresses = rowsOf(result, "addresses");

  function startEdit(addr) {
    setEditingId(addr._id);
    setForm({
      fullName: addr.fullName || "",
      phone: addr.phone || "",
      street: addr.street || "",
      city: addr.city || "",
      state: addr.state || "",
      postalCode: addr.postalCode || "",
      country: addr.country || "India",
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyAddress);
  }

  async function saveAddress(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        street: form.street.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        postalCode: form.postalCode.trim(),
        country: form.country.trim(),
      };

      if (editingId) {
        await request(API.address(editingId), {
          method: "PATCH",
          body: payload,
        });
        notify("Address updated!");
      } else {
        await request(API.addresses, {
          method: "POST",
          body: payload,
        });
        notify("Address saved!");
      }

      setEditingId(null);
      setForm(emptyAddress);
      reload();
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function setDefaultAddress(id) {
    try {
      await request(API.defaultAddress(id), { method: "PATCH" });
      notify("Default address updated");
      reload();
    } catch (err) {
      notify(err.message);
    }
  }

  async function deleteAddress(id) {
    if (!window.confirm("Delete this address?")) return;
    try {
      await request(API.address(id), { method: "DELETE" });
      if (editingId === id) cancelEdit();
      notify("Address deleted");
      reload();
    } catch (err) {
      notify(err.message);
    }
  }

  return (
    <div>
      <Heading
        title="My Account"
        subtitle="Profile & saved delivery addresses"
      />

      <div className="panel account-header">
        {profile?.profileImage && (
          <img src={profile.profileImage} alt="Profile" />
        )}
        <div>
          <h2>
            {profile?.firstName} {profile?.lastName}
          </h2>
          <p className="muted">{profile?.email}</p>
          <p className="text-xs text-[#0f5f47] font-semibold mt-1 uppercase">
            Roles: {(profile?.roles || ["buyer"]).join(", ")}
          </p>
        </div>
      </div>

      <ErrorMessage error={error} />

      <div className="two-columns">
        <div className="panel">
          <h2>Saved Addresses</h2>
          {loading ? (
            <Loading />
          ) : addresses.length === 0 ? (
            <p className="muted">No saved addresses yet.</p>
          ) : (
            addresses.map((addr) => (
              <div key={addr._id} className="address-card justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <strong>{addr.fullName}</strong> · {addr.phone}
                    {addr.isDefault && <span className="status">Default</span>}
                  </div>
                  <p className="muted">
                    {addr.street}, {addr.city}, {addr.state} - {addr.postalCode}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {!addr.isDefault && (
                    <button
                      type="button"
                      className="btn btn-small btn-outline"
                      onClick={() => setDefaultAddress(addr._id)}
                      title="Set as default"
                    >
                      <Check size={14} /> Default
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-small btn-outline"
                    onClick={() => startEdit(addr)}
                    title="Edit address"
                  >
                    <Pencil size={14} /> Edit
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => deleteAddress(addr._id)}
                    aria-label="Delete address"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={saveAddress} className="panel">
          <div className="flex items-center justify-between gap-2">
            <h2>{editingId ? "Edit Address" : "Add New Address"}</h2>
            {editingId && (
              <button
                type="button"
                className="btn btn-small btn-outline"
                onClick={cancelEdit}
              >
                <X size={15} /> Cancel
              </button>
            )}
          </div>

          <label>
            Full name
            <input
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            />
          </label>
          <label>
            Phone number
            <input
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </label>
          <label>
            Street address
            <input
              required
              value={form.street}
              onChange={(e) => setForm({ ...form, street: e.target.value })}
              placeholder="House no., street, landmark"
            />
          </label>
          <div className="form-grid">
            <label>
              City
              <input
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </label>
            <label>
              State
              <input
                required
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
              />
            </label>
          </div>
          <div className="form-grid">
            <label>
              Postal code
              <input
                required
                value={form.postalCode}
                onChange={(e) =>
                  setForm({ ...form, postalCode: e.target.value })
                }
              />
            </label>
            <label>
              Country
              <input
                required
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value })}
              />
            </label>
          </div>
          <button className="btn" disabled={busy}>
            {busy
              ? editingId
                ? "Updating..."
                : "Saving..."
              : editingId
                ? "Update Address"
                : "Save Address"}
          </button>
        </form>
      </div>
    </div>
  );
}