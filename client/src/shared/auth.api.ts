import axios from "axios";
import { AxiosClient } from "./axios.client";

interface DataToken {
  accessToken: string;
  refreshToken: string;
}
export const refreshToken = async () => {
  const refreshToken = localStorage.getItem("refresh_token");

  const res = await AxiosClient.post<DataToken>(`/api/auth/refresh`, {
    refreshToken,
  });

  return res.data;
};

export const logout = async () => {
  const refreshToken = localStorage.getItem("refresh_token");

  return AxiosClient.post<{ message: string }>(`/api/auth/logout`, {
    refreshToken,
  });
};
