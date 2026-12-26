import { apiClient } from "@/api/client";
import type {
  DeviceConfigCreate,
  DeviceConfigRead,
  DeviceScope,
  SimulatorConfig,
} from "@/types";

export async function listActiveDevices(
  workspaceId?: string | null,
): Promise<DeviceConfigRead[]> {
  const params = workspaceId ? { workspace_id: workspaceId } : undefined;
  const resp = await apiClient.get<DeviceConfigRead[]>("/api/devices", {
    params,
  });
  return resp.data;
}

export async function listAllDevices(
  workspaceId?: string | null,
): Promise<DeviceConfigRead[]> {
  const params = workspaceId ? { workspace_id: workspaceId } : undefined;
  const resp = await apiClient.get<DeviceConfigRead[]>("/api/admin/devices", {
    params,
  });
  return resp.data;
}

export async function getAvailableConfigs(
  workspaceId?: string | null,
): Promise<SimulatorConfig> {
  const params = workspaceId ? { workspace_id: workspaceId } : undefined;
  const resp = await apiClient.get<SimulatorConfig>(
    "/api/admin/devices/available",
    { params },
  );
  return resp.data;
}

export async function createDeviceConfig(
  payload: DeviceConfigCreate,
): Promise<DeviceConfigRead> {
  const resp = await apiClient.post<DeviceConfigRead>(
    "/api/admin/devices",
    payload,
  );
  return resp.data;
}

export async function updateDeviceConfig(
  id: string,
  payload: { name?: string; is_active?: boolean; scope?: DeviceScope },
): Promise<DeviceConfigRead> {
  const resp = await apiClient.patch<DeviceConfigRead>(
    `/api/admin/devices/${id}`,
    payload,
  );
  return resp.data;
}

export async function toggleDeviceConfig(
  id: string,
  isActive: boolean,
): Promise<DeviceConfigRead> {
  return updateDeviceConfig(id, { is_active: isActive });
}

export async function deleteDeviceConfig(
  id: string,
  destroyOnHost = false,
): Promise<void> {
  await apiClient.delete(`/api/admin/devices/${id}`, {
    params: destroyOnHost ? { destroy_on_host: true } : undefined,
  });
}
