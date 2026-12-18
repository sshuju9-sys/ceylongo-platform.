import type { Metadata } from "next";
import { AppShell } from "@/components/site/AppShell";
import { AdminNav } from "@/components/site/Nav";
import {
  AddAirportForm,
  AddDriverForm,
  AddVehicleCategoryForm,
  AddVehicleForm,
  AirportToggle,
  DriverFlagButton,
  VehicleFlagButton,
} from "@/components/forms/AdminFleetForms";
import { Alert } from "@/components/ui/Alert";
import { createClient } from "@/lib/supabase/server";
import type { Airport, Driver, Vehicle, VehicleCategory } from "@/lib/types";

export const metadata: Metadata = { title: "Fleet & Settings (admin)" };
export const dynamic = "force-dynamic";

export default async function AdminFleetPage() {
  const supabase = await createClient();
  const [airportsRes, catsRes, driversRes, vehiclesRes] = await Promise.all([
    supabase.from("airports").select("*").order("sort_order"),
    supabase.from("vehicle_categories").select("*").order("sort_order"),
    supabase.from("drivers").select("*").order("created_at", { ascending: false }),
    supabase.from("vehicles").select("*, vehicle_categories(name), drivers(full_name)").order("created_at", { ascending: false }),
  ]);

  const migrationPending = !!airportsRes.error || !!driversRes.error || !!vehiclesRes.error;
  const airports = (airportsRes.data ?? []) as Airport[];
  const categories = (catsRes.data ?? []) as VehicleCategory[];
  const drivers = (driversRes.data ?? []) as Driver[];
  const vehicles = (vehiclesRes.data ?? []) as (Vehicle & {
    vehicle_categories?: { name: string } | null;
    drivers?: { full_name: string } | null;
  })[];

  return (
    <AppShell title="Fleet & Settings" subtitle="Configure airports, vehicle categories, and verified partner drivers & vehicles." wide>
      <AdminNav active="fleet" />

      {migrationPending && (
        <Alert tone="warn">
          Database setup incomplete: apply the latest SQL migrations in Supabase SQL Editor to manage airports, drivers, and vehicles.
        </Alert>
      )}

      {/* Partner Drivers */}
      <section className="panel">
        <h2>Partner Drivers ({drivers.length})</h2>
        <p className="muted-text">Only verified, active drivers appear when assigning bookings.</p>
        <AddDriverForm />
        {drivers.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Home Area</th>
                  <th>Verified</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {drivers.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.full_name}</strong>
                      {d.license_number && <div className="muted-text">{d.license_number}</div>}
                    </td>
                    <td>{d.phone}</td>
                    <td>{d.home_area || "—"}</td>
                    <td>
                      <span className={`badge ${d.is_verified ? "badge-good" : "badge-warn"}`}>
                        {d.is_verified ? "Verified" : "Unverified"}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${d.is_active ? "badge-good" : "badge-bad"}`}>{d.is_active ? "Active" : "Inactive"}</span>
                    </td>
                    <td>
                      <div className="btn-row">
                        <DriverFlagButton id={d.id} field="is_verified" current={d.is_verified} labelOn="Verify" labelOff="Unverify" />
                        <DriverFlagButton id={d.id} field="is_active" current={d.is_active} labelOn="Activate" labelOff="Deactivate" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Partner Vehicles */}
      <section className="panel">
        <h2>Partner Vehicles ({vehicles.length})</h2>
        <p className="muted-text">Only verified, active vehicles count toward verified fleet availability and booking assignment.</p>
        <AddVehicleForm categories={categories} drivers={drivers} />
        {vehicles.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Registration</th>
                  <th>Category &amp; Model</th>
                  <th>Seats</th>
                  <th>Default Driver</th>
                  <th>Verified</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {vehicles.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <strong>{v.registration_number}</strong>
                    </td>
                    <td>
                      <div>{v.make_model}</div>
                      <small className="muted-text">{v.vehicle_categories?.name ?? "—"}</small>
                    </td>
                    <td>{v.seat_capacity}</td>
                    <td>{v.drivers?.full_name ?? "—"}</td>
                    <td>
                      <span className={`badge ${v.is_verified ? "badge-good" : "badge-warn"}`}>
                        {v.is_verified ? "Verified" : "Unverified"}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${v.is_active ? "badge-good" : "badge-bad"}`}>{v.is_active ? "Active" : "Inactive"}</span>
                    </td>
                    <td>
                      <div className="btn-row">
                        <VehicleFlagButton id={v.id} field="is_verified" current={v.is_verified} labelOn="Verify" labelOff="Unverify" />
                        <VehicleFlagButton id={v.id} field="is_active" current={v.is_active} labelOn="Activate" labelOff="Deactivate" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Airports */}
      <section className="panel">
        <h2>Configured Airports ({airports.length})</h2>
        <AddAirportForm />
        {airports.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>City</th>
                  <th>Coordinates</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {airports.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.code}</strong>
                      {a.is_default && (
                        <div>
                          <span className="badge badge-info">Default</span>
                        </div>
                      )}
                    </td>
                    <td>
                      <div>{a.name_en}</div>
                      {a.name_ta && <small className="muted-text">{a.name_ta}</small>}
                    </td>
                    <td>{a.city}</td>
                    <td>
                      {a.latitude.toFixed(4)}, {a.longitude.toFixed(4)}
                    </td>
                    <td>
                      <span className={`badge ${a.is_active ? "badge-good" : "badge-bad"}`}>{a.is_active ? "Active" : "Inactive"}</span>
                    </td>
                    <td>
                      <AirportToggle airport={a} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Vehicle Categories */}
      <section className="panel">
        <h2>Vehicle Categories ({categories.length})</h2>
        <AddVehicleCategoryForm />
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Slug</th>
                <th>Max Passengers</th>
                <th>Luggage</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.name}</strong>
                    <div className="muted-text">{c.description}</div>
                  </td>
                  <td>{c.slug}</td>
                  <td>{c.max_passengers}</td>
                  <td>{c.luggage_capacity}</td>
                  <td>
                    <span className={`badge ${c.is_active ? "badge-good" : "badge-bad"}`}>{c.is_active ? "Active" : "Inactive"}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
