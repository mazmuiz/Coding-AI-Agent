package com.carter.codingaiagent

import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.MultipartBody
import com.google.gson.Gson
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

object Api {
    var baseUrl = BuildConfig.BASE_URL
    private val client = OkHttpClient()
    private val gson = Gson()
    suspend fun get(path:String): String = request(Request.Builder().url(baseUrl+path).get().build())
    suspend fun post(path:String, body:Any): String {
        val json=gson.toJson(body).toRequestBody("application/json".toMediaType())
        return request(Request.Builder().url(baseUrl+path).post(json).build())
    }
    suspend fun put(path:String, body:Any): String {
        val json=gson.toJson(body).toRequestBody("application/json".toMediaType())
        return request(Request.Builder().url(baseUrl+path).put(json).build())
    }

    suspend fun uploadZip(projectId:String, filename:String, bytes:ByteArray):String {
        val body=MultipartBody.Builder().setType(MultipartBody.FORM)
            .addFormDataPart("file",filename,bytes.toRequestBody("application/zip".toMediaType())).build()
        val req=Request.Builder().url("$baseUrl/api/projects/$projectId/upload").post(body).build()
        return request(req)
    }
    private suspend fun request(req:Request):String=withContext(Dispatchers.IO){
        client.newCall(req).execute().use { r ->
            val body=r.body?.string().orEmpty()
            if(!r.isSuccessful) error("HTTP ${r.code}: $body")
            body
        }
    }
}
